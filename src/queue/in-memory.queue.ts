import { v4 as uuidv4 } from 'uuid';
import { IEventQueue } from './interface';
import { RetailEvent, QueueMessage } from '../shared/types';
import { createServiceLogger } from '../shared/logger';
import { QueueError } from '../shared/errors';

const log = createServiceLogger('in-memory-queue');

/**
 * In-memory queue implementation for development and testing.
 * NOT suitable for production — no persistence, no distribution.
 */
export class InMemoryQueue implements IEventQueue {
  private queue: QueueMessage<RetailEvent>[] = [];
  private handler: ((message: QueueMessage<RetailEvent>) => Promise<void>) | null = null;
  private processing = false;
  private pollTimer: NodeJS.Timeout | null = null;
  private closed = false;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;

  constructor(
    private readonly pollIntervalMs: number = 100,
    maxRetries: number = 3,
    retryDelayMs: number = 500,
  ) {
    this.maxRetries = maxRetries;
    this.retryDelayMs = retryDelayMs;
    log.info('In-memory queue initialized');
  }

  async publish(event: RetailEvent): Promise<void> {
    if (this.closed) throw new QueueError('Queue is closed');

    const message: QueueMessage<RetailEvent> = {
      id: uuidv4(),
      payload: event,
      timestamp: new Date().toISOString(),
      attempt: 0,
    };

    this.queue.push(message);
    log.debug({ eventId: event.event_id }, 'Event published to in-memory queue');

    // Trigger immediate processing if handler is registered
    if (this.handler && !this.processing) {
      this.processNext();
    }
  }

  async publishBatch(events: RetailEvent[]): Promise<void> {
    for (const event of events) {
      await this.publish(event);
    }
    log.info({ count: events.length }, 'Batch published to in-memory queue');
  }

  async consume(handler: (message: QueueMessage<RetailEvent>) => Promise<void>): Promise<void> {
    this.handler = handler;

    // Start polling for messages
    this.pollTimer = setInterval(() => {
      if (!this.processing && this.queue.length > 0) {
        this.processNext();
      }
    }, this.pollIntervalMs);

    log.info('Consumer registered on in-memory queue');
  }

  private async processNext(): Promise<void> {
    if (this.processing || this.queue.length === 0 || !this.handler) return;

    this.processing = true;
    const message = this.queue.shift()!;
    message.attempt++;

    try {
      await this.handler(message);
      log.debug({ messageId: message.id, eventId: message.payload.event_id }, 'Message processed');
    } catch (err) {
      log.error({ messageId: message.id, attempt: message.attempt, err }, 'Message processing failed');

      if (message.attempt < this.maxRetries) {
        // Re-enqueue with delay
        setTimeout(() => {
          this.queue.push(message);
          log.info(
            { messageId: message.id, attempt: message.attempt, maxRetries: this.maxRetries },
            'Message re-enqueued for retry',
          );
        }, this.retryDelayMs * message.attempt);
      } else {
        log.error(
          { messageId: message.id, eventId: message.payload.event_id },
          'Message exhausted all retries — moving to dead letter',
        );
      }
    } finally {
      this.processing = false;
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    log.info({ remainingMessages: this.queue.length }, 'In-memory queue closed');
  }

  async isHealthy(): Promise<boolean> {
    return !this.closed;
  }

  /** For testing: get current queue depth. */
  getDepth(): number {
    return this.queue.length;
  }
}
