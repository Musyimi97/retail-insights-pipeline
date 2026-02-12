import { v4 as uuidv4 } from 'uuid';
import { EventProcessor, ProcessingResult } from '../../src/processing-worker/services/event-processor';
import { QueueMessage, RetailEvent } from '../../src/shared/types';

// ========================
// Mock Dependencies
// ========================

const mockIsProcessed = jest.fn();
const mockMarkSuccess = jest.fn();
const mockMarkFailed = jest.fn();

jest.mock('../../src/database/repositories', () => ({
  idempotencyRepository: {
    isProcessed: (...args: any[]) => mockIsProcessed(...args),
    markSuccess: (...args: any[]) => mockMarkSuccess(...args),
    markFailed: (...args: any[]) => mockMarkFailed(...args),
  },
  storeRepository: {
    findOrCreate: jest.fn().mockResolvedValue(1),
  },
  productRepository: {
    findOrCreate: jest.fn().mockResolvedValue(1),
  },
  timeRepository: {
    findOrCreate: jest.fn().mockResolvedValue(1),
  },
  salesRepository: {
    insert: jest.fn().mockResolvedValue(42),
    upsertDailyAggregation: jest.fn().mockResolvedValue(undefined),
  },
  inventoryRepository: {
    getRecentSalesVolume: jest.fn().mockResolvedValue(5),
    createAlert: jest.fn().mockResolvedValue(1),
  },
}));

const mockClient = {
  query: jest.fn().mockResolvedValue({ rows: [] }),
  release: jest.fn(),
};

jest.mock('../../src/database/connection', () => ({
  withTransaction: jest.fn(async (fn: (client: any) => Promise<any>) => {
    return fn(mockClient);
  }),
  query: jest.fn(),
  checkHealth: jest.fn().mockResolvedValue(true),
}));

jest.mock('../../src/shared/logger', () => ({
  createServiceLogger: () => ({
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    fatal: jest.fn(),
  }),
}));

// ========================
// Test Helpers
// ========================

function createTestEvent(overrides?: Partial<RetailEvent>): RetailEvent {
  return {
    event_id: uuidv4(),
    store_id: 'STORE-001',
    product_id: 'PROD-001',
    quantity: 2,
    price: 29.99,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

function createTestMessage(
  event?: RetailEvent,
  attempt: number = 1,
): QueueMessage<RetailEvent> {
  const e = event ?? createTestEvent();
  return {
    id: uuidv4(),
    payload: e,
    timestamp: new Date().toISOString(),
    attempt,
  };
}

// ========================
// Tests
// ========================

describe('EventProcessor', () => {
  let processor: EventProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = new EventProcessor();
    mockIsProcessed.mockResolvedValue(false);
    mockMarkSuccess.mockResolvedValue(undefined);
    mockMarkFailed.mockResolvedValue(undefined);
  });

  describe('process', () => {
    it('should process a new event successfully', async () => {
      const message = createTestMessage();
      const result = await processor.process(message);

      expect(result.status).toBe('processed');
      expect(result.eventId).toBe(message.payload.event_id);
      expect(result.saleId).toBeDefined();
      expect(mockIsProcessed).toHaveBeenCalledWith(message.payload.event_id);
      expect(mockMarkSuccess).toHaveBeenCalled();
    });

    it('should skip duplicate events', async () => {
      mockIsProcessed.mockResolvedValue(true);

      const message = createTestMessage();
      const result = await processor.process(message);

      expect(result.status).toBe('duplicate');
      expect(result.eventId).toBe(message.payload.event_id);
      expect(mockMarkSuccess).not.toHaveBeenCalled();
    });

    it('should handle processing failures and track them', async () => {
      const { withTransaction } = require('../../src/database/connection');
      withTransaction.mockRejectedValueOnce(new Error('DB connection lost'));

      const message = createTestMessage();

      await expect(processor.process(message)).rejects.toThrow('DB connection lost');

      expect(mockMarkFailed).toHaveBeenCalledWith(
        message.payload.event_id,
        'DB connection lost',
        message.attempt,
      );
    });

    it('should pass correct sale parameters', async () => {
      const event = createTestEvent({
        quantity: 5,
        price: 19.99,
      });
      const message = createTestMessage(event);

      const { salesRepository } = require('../../src/database/repositories');

      await processor.process(message);

      expect(salesRepository.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          eventId: event.event_id,
          quantity: 5,
          unitPrice: 19.99,
          totalAmount: expect.closeTo(99.95, 1),
        }),
        expect.anything(),
      );
    });

    it('should resolve all dimension keys in parallel', async () => {
      const { storeRepository, productRepository, timeRepository } =
        require('../../src/database/repositories');

      const message = createTestMessage();
      await processor.process(message);

      expect(storeRepository.findOrCreate).toHaveBeenCalledWith(
        message.payload.store_id,
        expect.anything(),
      );
      expect(productRepository.findOrCreate).toHaveBeenCalledWith(
        message.payload.product_id,
        expect.anything(),
      );
      expect(timeRepository.findOrCreate).toHaveBeenCalledWith(
        message.payload.timestamp,
        expect.anything(),
      );
    });

    it('should aggregate revenue after inserting the fact', async () => {
      const { salesRepository } = require('../../src/database/repositories');

      const message = createTestMessage();
      await processor.process(message);

      expect(salesRepository.upsertDailyAggregation).toHaveBeenCalled();
    });

    it('should continue processing even if inventory alerting fails', async () => {
      const { inventoryRepository } = require('../../src/database/repositories');
      inventoryRepository.getRecentSalesVolume.mockRejectedValueOnce(
        new Error('Alert service down'),
      );

      const message = createTestMessage();
      const result = await processor.process(message);

      // Should still succeed
      expect(result.status).toBe('processed');
    });

    it('should track attempt count from the message', async () => {
      const { withTransaction } = require('../../src/database/connection');
      withTransaction.mockRejectedValueOnce(new Error('Transient error'));

      const message = createTestMessage(undefined, 2);

      await expect(processor.process(message)).rejects.toThrow();

      expect(mockMarkFailed).toHaveBeenCalledWith(
        message.payload.event_id,
        'Transient error',
        2,
      );
    });
  });
});
