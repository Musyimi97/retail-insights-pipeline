import { v4 as uuidv4 } from 'uuid';
import {
  validateRetailEvent,
  safeValidateRetailEvent,
  validateRetailEventBatch,
} from '../../src/shared/validation';

describe('RetailEvent Validation', () => {
  const validEvent = {
    event_id: uuidv4(),
    store_id: 'STORE-001',
    product_id: 'PROD-001',
    quantity: 3,
    price: 29.99,
    timestamp: new Date().toISOString(),
  };

  describe('validateRetailEvent', () => {
    it('should accept a valid event', () => {
      const result = validateRetailEvent(validEvent);
      expect(result.event_id).toBe(validEvent.event_id);
      expect(result.quantity).toBe(3);
      expect(result.price).toBe(29.99);
    });

    it('should reject missing event_id', () => {
      const { event_id, ...eventWithout } = validEvent;
      expect(() => validateRetailEvent(eventWithout)).toThrow();
    });

    it('should reject non-UUID event_id', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, event_id: 'not-a-uuid' }),
      ).toThrow(/uuid/i);
    });

    it('should reject zero quantity', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, quantity: 0 }),
      ).toThrow(/positive/i);
    });

    it('should reject negative quantity', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, quantity: -1 }),
      ).toThrow(/positive/i);
    });

    it('should reject non-integer quantity', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, quantity: 1.5 }),
      ).toThrow(/integer/i);
    });

    it('should reject negative price', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, price: -10 }),
      ).toThrow(/positive/i);
    });

    it('should reject price with more than 2 decimal places', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, price: 9.999 }),
      ).toThrow(/decimal/i);
    });

    it('should reject invalid timestamp', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, timestamp: 'not-a-date' }),
      ).toThrow(/datetime/i);
    });

    it('should reject empty store_id', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, store_id: '' }),
      ).toThrow();
    });

    it('should reject empty product_id', () => {
      expect(() =>
        validateRetailEvent({ ...validEvent, product_id: '' }),
      ).toThrow();
    });
  });

  describe('safeValidateRetailEvent', () => {
    it('should return success for valid events', () => {
      const result = safeValidateRetailEvent(validEvent);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.event_id).toBe(validEvent.event_id);
      }
    });

    it('should return error for invalid events without throwing', () => {
      const result = safeValidateRetailEvent({ quantity: -1 });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.length).toBeGreaterThan(0);
      }
    });
  });

  describe('validateRetailEventBatch', () => {
    it('should accept a valid batch', () => {
      const batch = [
        validEvent,
        { ...validEvent, event_id: uuidv4() },
      ];
      const result = validateRetailEventBatch(batch);
      expect(result).toHaveLength(2);
    });

    it('should reject an empty batch', () => {
      expect(() => validateRetailEventBatch([])).toThrow();
    });

    it('should reject batch with invalid event', () => {
      const batch = [validEvent, { ...validEvent, quantity: -1 }];
      expect(() => validateRetailEventBatch(batch)).toThrow();
    });
  });
});
