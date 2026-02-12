import { Queue, Worker, Job, ConnectionOptions } from 'bullmq';
import { v4 as uuidv4 } from 'uuid';
import { IEventQueue } from './interface';
import { RetailEvent, QueueMessage } from '../shared/types';
import { config } from '../config';
import { createServiceLogger } from '../shared/logger';
import { QueueError } from '../shared/errors';

const log = createServiceLogger('bullmq-queue');

/**
 * BullMQ-backed queue implementation.
 * Production-ready with Redis persistence, retries, and backpressure.
 * Designed to be swappable with AWS SQS in a cloud deployment.
 */
export class BullMQEventQueue implements IEventQueue {
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private readonly connectionOpts: ConnectionOptions;
  private closed = false;

  constructor() {
    this.connectionOpts = {
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password || undefined,
      maxRetriesPerRequest: null, // Required by BullMQ
    };

    this.queue = new Queue(config.queue.name, {
      connection: this.connectionOpts,
      defaultJobOptions: {
        attempts: config.queue.maxRetries,
        backoff: {
          type: 'exponential',
          delay: config.queue.retryDelayMs,
        },
        removeOnComplete: {
          age: 24 * 3600,   // Keep completed jobs for 24h
          count: 10_000,     // Keep last 10k completed
        },
        removeOnFail: {
          age: 7 * 24 * 3600, // Keep failed jobs for 7 days
        },
      },
    });

    log.info({ queueName: config.queue.name }, 'BullMQ queue initialized');
  }

  async publish(event: RetailEvent): Promise<void> {
    if (this.closed || !this.queue) throw new QueueError('Queue is closed');

    const message: QueueMessage<RetailEvent> = {
      id: uuidv4(),
      payload: event,
      timestamp: new Date().toISOString(),
      attempt: 0,
    };

    await this.queue.add('retail-event', message, {
      jobId: event.event_id, // Prevents duplicate job IDs
    });

    log.debug({ eventId: event.event_id }, 'Event published to BullMQ');
  }

  async publishBatch(events: RetailEvent[]): Promise<void> {
    if (this.closed || !this.queue) throw new QueueError('Queue is closed');

    const jobs = events.map((event) => ({
      name: 'retail-event',
      data: {
        id: uuidv4(),
        payload: event,
        timestamp: new Date().toISOString(),
        attempt: 0,
      } as QueueMessage<RetailEvent>,
      opts: { jobId: event.event_id },
    }));

    await this.queue.addBulk(jobs);
    log.info({ count: events.length }, 'Batch published to BullMQ');
  }

  async consume(handler: (message: QueueMessage<RetailEvent>) => Promise<void>): Promise<void> {
    this.worker = new Worker(
      config.queue.name,
      async (job: Job<QueueMessage<RetailEvent>>) => {
        const message = job.data;
        message.attempt = job.attemptsMade + 1;

        log.debug(
          { jobId: job.id, eventId: message.payload.event_id, attempt: message.attempt },
          'Processing job',
        );

        await handler(message);
      },
      {
        connection: this.connectionOpts,
        concurrency: config.queue.concurrency,
        limiter: {
          max: 100,
          duration: 1000, // Rate limit: 100 jobs per second
        },
      },
    );

    this.worker.on('completed', (job) => {
      log.debug({ jobId: job.id }, 'Job completed');
    });

    this.worker.on('failed', (job, err) => {
      log.error(
        { jobId: job?.id, attempt: job?.attemptsMade, err: err.message },
        'Job failed',
      );
    });

    this.worker.on('error', (err) => {
      log.error({ err }, 'Worker error');
    });

    log.info(
      { concurrency: config.queue.concurrency, queue: config.queue.name },
      'BullMQ consumer started',
    );
  }

  async close(): Promise<void> {
    this.closed = true;

    if (this.worker) {
      await this.worker.close();
      this.worker = null;
    }

    if (this.queue) {
      await this.queue.close();
      this.queue = null;
    }

    log.info('BullMQ queue closed');
  }

  async isHealthy(): Promise<boolean> {
    try {
      if (!this.queue) return false;
      // BullMQ Queue exposes a client property for health checks
      await this.queue.client;
      return true;
    } catch {
      return false;
    }
  }
}
