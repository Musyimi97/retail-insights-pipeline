import { z } from 'zod';

/**
 * Zod schema for validating retail transaction events.
 * Enforces strict typing and format constraints.
 */
export const RetailEventSchema = z.object({
  event_id: z
    .string()
    .uuid({ message: 'event_id must be a valid UUID' }),

  store_id: z
    .string()
    .min(1, 'store_id is required')
    .max(50, 'store_id must be <= 50 characters'),

  product_id: z
    .string()
    .min(1, 'product_id is required')
    .max(50, 'product_id must be <= 50 characters'),

  quantity: z
    .number()
    .int('quantity must be an integer')
    .positive('quantity must be positive')
    .max(100_000, 'quantity must be <= 100,000'),

  price: z
    .number()
    .positive('price must be positive')
    .max(1_000_000, 'price must be <= 1,000,000')
    .multipleOf(0.01, 'price must have at most 2 decimal places'),

  timestamp: z
    .string()
    .datetime({ message: 'timestamp must be a valid ISO8601 datetime' }),
});

/**
 * Schema for validating an array of retail events (batch ingestion).
 */
export const RetailEventBatchSchema = z.array(RetailEventSchema).min(1).max(1000);

/**
 * Validate a single retail event. Returns parsed data or throws.
 */
export function validateRetailEvent(data: unknown) {
  return RetailEventSchema.parse(data);
}

/**
 * Safe validation — returns result object instead of throwing.
 */
export function safeValidateRetailEvent(data: unknown) {
  return RetailEventSchema.safeParse(data);
}

/**
 * Validate a batch of retail events.
 */
export function validateRetailEventBatch(data: unknown) {
  return RetailEventBatchSchema.parse(data);
}

/**
 * Query parameter schemas for analytics endpoints.
 */
export const TopProductsQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(100).default(10),
  start_date: z.string().datetime().optional(),
  end_date: z.string().datetime().optional(),
  category: z.string().optional(),
});

export const RevenueByStoreQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(100).default(10),
  start_date: z.string().datetime().optional(),
  end_date: z.string().datetime().optional(),
  region: z.string().optional(),
});
