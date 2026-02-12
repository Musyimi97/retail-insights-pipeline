import { RetailEvent } from '../../shared/types';
import { inventoryRepository } from '../../database/repositories';
import { config } from '../../config';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('inventory-alerter');

/**
 * Evaluates whether a retail event should trigger an inventory alert.
 * Checks sales velocity and compares against the configured threshold.
 *
 * In a real system this would query actual inventory levels from
 * an inventory management service. Here we use sales velocity as a proxy.
 */
export async function evaluateInventoryAlert(event: RetailEvent): Promise<void> {
  const threshold = config.worker.inventoryAlertThreshold;

  // Check 24h sales volume for this product at this store
  const recentVolume = await inventoryRepository.getRecentSalesVolume(
    event.store_id,
    event.product_id,
  );

  const totalWithCurrent = recentVolume + event.quantity;

  if (totalWithCurrent >= threshold) {
    await inventoryRepository.createAlert({
      storeId: event.store_id,
      productId: event.product_id,
      currentQuantity: totalWithCurrent,
      threshold,
      alertType: 'high_velocity',
    });

    log.warn(
      {
        storeId: event.store_id,
        productId: event.product_id,
        volume: totalWithCurrent,
        threshold,
      },
      'High velocity inventory alert triggered',
    );
  }
}
