import { PoolClient } from 'pg';
import { RetailEvent } from '../../shared/types';
import { salesRepository } from '../../database/repositories';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('revenue-aggregator');

/**
 * Handles revenue aggregation for a processed retail event.
 * Updates the daily aggregation table for fast analytical reads.
 */
export async function aggregateRevenue(
  event: RetailEvent,
  storeKey: number,
  productKey: number,
  client: PoolClient,
): Promise<void> {
  const saleDate = new Date(event.timestamp).toISOString().split('T')[0];
  const totalAmount = event.quantity * event.price;

  await salesRepository.upsertDailyAggregation(
    storeKey,
    productKey,
    saleDate,
    event.quantity,
    totalAmount,
    client,
  );

  log.debug(
    {
      eventId: event.event_id,
      storeKey,
      productKey,
      saleDate,
      revenue: totalAmount,
    },
    'Revenue aggregated',
  );
}
