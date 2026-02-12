import {
  AppError,
  ValidationError,
  NotFoundError,
  ConflictError,
  DatabaseError,
  QueueError,
  isOperationalError,
} from '../../src/shared/errors';

describe('Error Classes', () => {
  describe('AppError', () => {
    it('should create with default values', () => {
      const err = new AppError('test error');
      expect(err.message).toBe('test error');
      expect(err.statusCode).toBe(500);
      expect(err.isOperational).toBe(true);
    });

    it('should create with custom values', () => {
      const ctx = { key: 'value' };
      const err = new AppError('custom', 418, false, ctx);
      expect(err.statusCode).toBe(418);
      expect(err.isOperational).toBe(false);
      expect(err.context).toEqual(ctx);
    });

    it('should be instanceof Error', () => {
      const err = new AppError('test');
      expect(err).toBeInstanceOf(Error);
      expect(err).toBeInstanceOf(AppError);
    });
  });

  describe('ValidationError', () => {
    it('should create with 400 status', () => {
      const err = new ValidationError('bad input');
      expect(err.statusCode).toBe(400);
      expect(err.isOperational).toBe(true);
    });
  });

  describe('NotFoundError', () => {
    it('should create with resource name and id', () => {
      const err = new NotFoundError('Store', 'STORE-999');
      expect(err.statusCode).toBe(404);
      expect(err.message).toContain('Store');
      expect(err.message).toContain('STORE-999');
    });

    it('should create without id', () => {
      const err = new NotFoundError('Product');
      expect(err.message).toContain('Product');
    });
  });

  describe('DatabaseError', () => {
    it('should be non-operational by default', () => {
      const err = new DatabaseError('connection lost');
      expect(err.isOperational).toBe(false);
      expect(err.statusCode).toBe(500);
    });
  });

  describe('isOperationalError', () => {
    it('should return true for operational AppErrors', () => {
      expect(isOperationalError(new ValidationError('test'))).toBe(true);
    });

    it('should return false for non-operational AppErrors', () => {
      expect(isOperationalError(new DatabaseError('test'))).toBe(false);
    });

    it('should return false for plain Errors', () => {
      expect(isOperationalError(new Error('test'))).toBe(false);
    });

    it('should return false for non-error values', () => {
      expect(isOperationalError('string')).toBe(false);
      expect(isOperationalError(null)).toBe(false);
    });
  });
});
