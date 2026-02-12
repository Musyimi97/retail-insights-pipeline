import { RetailEvent, QueueMessage } from '../../shared/types';
import { withTransaction } from '../../database/connection';
import {
  idempotencyRepository,
  storeRepository,
  productRepository,
  timeRepository,
  salesRepository,
} from '../../database/repositories';
import { aggregateRevenue } from '../handlers/revenue-aggregator';
import { evaluateInventoryAlert } from '../handlers/inventory-alerter';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('event-processor');

export interface ProcessingResult {
  eventId: string;
  status: 'processed' | 'duplicate' | 'failed';
  saleId?: number;
  error?: string;
}

/**
 * Core event processing service.
 * Orchestrates the full pipeline: idempotency check → dimension lookup →
 * fact insert → aggregation → inventory alerting.
 *
 * All writes happen within a single database transaction for consistency.
 */
export class EventProcessor {
  /**
   * Process a single retail event from the queue.
   */
  async process(message: QueueMessage<RetailEvent>): Promise<ProcessingResult> {
    const event = message.payload;
    const startTime = Date.now();

    log.info(
      { eventId: event.event_id, attempt: message.attempt },
      'Processing event',
    );

    try {
      // ========================
      // Step 1: Idempotency Check
      // ========================
      const alreadyProcessed = await idempotencyRepository.isProcessed(event.event_id);
      if (alreadyProcessed) {
        log.info({ eventId: event.event_id }, 'Duplicate event — skipping');
        return { eventId: event.event_id, status: 'duplicate' };
      }

      // ========================
      // Step 2: Transactional Processing
      // ========================
      const saleId = await withTransaction(async (client) => {
        // Resolve dimension keys (upsert if new)
        const [storeKey, productKey, timeKey] = await Promise.all([
          storeRepository.findOrCreate(event.store_id, client),
          productRepository.findOrCreate(event.product_id, client),
          timeRepository.findOrCreate(event.timestamp, client),
        ]);

        // Insert fact record
        const totalAmount = event.quantity * event.price;
        const id = await salesRepository.insert(
          {
            eventId: event.event_id,
            storeKey,
            productKey,
            timeKey,
            quantity: event.quantity,
            unitPrice: event.price,
            totalAmount,
          },
          client,
        );

        // Revenue aggregation
        await aggregateRevenue(event, storeKey, productKey, client);

        // Mark as processed (idempotency)
        await idempotencyRepository.markSuccess(event.event_id, client);

        return id;
      });

      // ========================
      // Step 3: Post-Transaction Side Effects
      // ========================
      // Inventory alerting runs outside the main transaction
      // to avoid blocking the critical path
      try {
        await evaluateInventoryAlert(event);
      } catch (alertErr) {
        // Non-critical — log but don't fail the event
        log.warn(
          { eventId: event.event_id, err: alertErr },
          'Inventory alert evaluation failed (non-critical)',
        );
      }

      const duration = Date.now() - startTime;
      log.info(
        { eventId: event.event_id, saleId, duration },
        'Event processed successfully',
      );

      return { eventId: event.event_id, status: 'processed', saleId };
    } catch (err) {
      const duration = Date.now() - startTime;
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';

      log.error(
        { eventId: event.event_id, attempt: message.attempt, duration, err },
        'Event processing failed',
      );

      // Track failure for monitoring
      await idempotencyRepository.markFailed(
        event.event_id,
        errorMessage,
        message.attempt,
      ).catch((trackErr) => {
        log.error({ err: trackErr }, 'Failed to track processing failure');
      });

      // Re-throw to trigger queue retry
      throw err;
    }
  }
}

export const eventProcessor = new EventProcessor();
