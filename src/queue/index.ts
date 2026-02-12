import { IEventQueue } from './interface';
import { InMemoryQueue } from './in-memory.queue';
import { BullMQEventQueue } from './bullmq.queue';
import { config } from '../config';
import { createServiceLogger } from '../shared/logger';

const log = createServiceLogger('queue-factory');

/**
 * Queue factory — creates the appropriate queue implementation
 * based on configuration. Enables local dev (in-memory) vs
 * production (BullMQ/Redis) without code changes.
 */
export function createEventQueue(): IEventQueue {
  const queueType = config.queue.type;

  switch (queueType) {
    case 'bullmq':
      log.info('Creating BullMQ event queue');
      return new BullMQEventQueue();

    case 'in-memory':
      log.info('Creating in-memory event queue');
      return new InMemoryQueue(
        config.worker.pollIntervalMs,
        config.queue.maxRetries,
        config.queue.retryDelayMs,
      );

    default:
      throw new Error(`Unknown queue type: ${queueType}`);
  }
}

export { IEventQueue } from './interface';
export { InMemoryQueue } from './in-memory.queue';
export { BullMQEventQueue } from './bullmq.queue';
