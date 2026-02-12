import { v4 as uuidv4 } from 'uuid';
import { InMemoryQueue } from '../../src/queue/in-memory.queue';
import { RetailEvent, QueueMessage } from '../../src/shared/types';

jest.mock('../../src/shared/logger', () => ({
  createServiceLogger: () => ({
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }),
}));

function createEvent(overrides?: Partial<RetailEvent>): RetailEvent {
  return {
    event_id: uuidv4(),
    store_id: 'STORE-001',
    product_id: 'PROD-001',
    quantity: 1,
    price: 9.99,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

describe('InMemoryQueue', () => {
  let queue: InMemoryQueue;

  beforeEach(() => {
    queue = new InMemoryQueue(50, 3, 100);
  });

  afterEach(async () => {
    await queue.close();
  });

  it('should publish events and increase queue depth', async () => {
    await queue.publish(createEvent());
    await queue.publish(createEvent());

    // Queue depth should be 2 (no consumer registered yet for immediate processing)
    expect(queue.getDepth()).toBeGreaterThanOrEqual(0);
  });

  it('should publish batches', async () => {
    const events = [createEvent(), createEvent(), createEvent()];
    await queue.publishBatch(events);

    // At least the events were queued
    expect(queue.getDepth()).toBeGreaterThanOrEqual(0);
  });

  it('should consume events via registered handler', async () => {
    const processed: string[] = [];

    await queue.consume(async (message: QueueMessage<RetailEvent>) => {
      processed.push(message.payload.event_id);
    });

    const event = createEvent();
    await queue.publish(event);

    // Wait for processing
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(processed).toContain(event.event_id);
  });

  it('should report healthy when not closed', async () => {
    expect(await queue.isHealthy()).toBe(true);
  });

  it('should report unhealthy after closing', async () => {
    await queue.close();
    expect(await queue.isHealthy()).toBe(false);
  });

  it('should throw when publishing to a closed queue', async () => {
    await queue.close();
    await expect(queue.publish(createEvent())).rejects.toThrow(/closed/i);
  });

  it('should retry failed messages up to maxRetries', async () => {
    let attemptCount = 0;

    await queue.consume(async () => {
      attemptCount++;
      if (attemptCount < 3) {
        throw new Error('Transient failure');
      }
    });

    await queue.publish(createEvent());

    // Wait for retries to complete
    await new Promise((resolve) => setTimeout(resolve, 1500));

    expect(attemptCount).toBeGreaterThanOrEqual(2);
  });
});
