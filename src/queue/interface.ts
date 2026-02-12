import { RetailEvent, QueueMessage } from '../shared/types';

/**
 * Abstract queue interface — enables swapping BullMQ for AWS SQS
 * or any other message broker without changing consumers/producers.
 */
export interface IEventQueue {
  /**
   * Publish a single event to the queue.
   */
  publish(event: RetailEvent): Promise<void>;

  /**
   * Publish a batch of events to the queue.
   */
  publishBatch(events: RetailEvent[]): Promise<void>;

  /**
   * Register a handler to consume events from the queue.
   * The handler receives a QueueMessage and should throw on failure
   * to trigger retry behavior.
   */
  consume(handler: (message: QueueMessage<RetailEvent>) => Promise<void>): Promise<void>;

  /**
   * Graceful shutdown — close connections and drain in-flight messages.
   */
  close(): Promise<void>;

  /**
   * Health check for the queue backend.
   */
  isHealthy(): Promise<boolean>;
}

/**
 * Queue factory type.
 */
export type QueueFactory = () => IEventQueue;
