import { IEventQueue } from '../queue/interface';
import { eventProcessor } from './services/event-processor';
import { createServiceLogger } from '../shared/logger';

const log = createServiceLogger('worker');

/**
 * Starts the processing worker.
 * Registers the event processor as the queue consumer.
 */
export async function startWorker(queue: IEventQueue): Promise<void> {
  log.info('Starting processing worker...');

  await queue.consume(async (message) => {
    await eventProcessor.process(message);
  });

  log.info('Processing worker started — consuming events');
}
