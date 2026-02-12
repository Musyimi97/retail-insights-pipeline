import { PoolClient } from 'pg';
import { query } from '../connection';
import { InventoryAlert } from '../../shared/types';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('inventory-repository');

export class InventoryRepository {
  /**
   * Create an inventory alert record.
   */
  async createAlert(
    alert: {
      storeId: string;
      productId: string;
      currentQuantity: number;
      threshold: number;
      alertType: 'low_stock' | 'high_velocity';
    },
    client?: PoolClient,
  ): Promise<number> {
    const executor = client ?? { query: (text: string, params?: unknown[]) => query(text, params) };

    const result = await executor.query(
      `INSERT INTO inventory_alerts (store_id, product_id, current_quantity, threshold, alert_type)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING alert_id`,
      [alert.storeId, alert.productId, alert.currentQuantity, alert.threshold, alert.alertType],
    );

    return result.rows[0].alert_id;
  }

  /**
   * Check cumulative sales velocity for a product at a store (last 24h).
   */
  async getRecentSalesVolume(
    storeId: string,
    productId: string,
  ): Promise<number> {
    const result = await query<{ total_quantity: string }>(
      `SELECT COALESCE(SUM(fs.quantity), 0) AS total_quantity
       FROM fact_sales fs
       JOIN dim_store ds ON fs.store_key = ds.store_key
       JOIN dim_product dp ON fs.product_key = dp.product_key
       WHERE ds.store_id = $1
         AND dp.product_id = $2
         AND fs.created_at >= NOW() - INTERVAL '24 hours'`,
      [storeId, productId],
    );

    return parseInt(result.rows[0]?.total_quantity ?? '0', 10);
  }

  /**
   * Get recent unacknowledged alerts.
   */
  async getActiveAlerts(limit: number = 50): Promise<InventoryAlert[]> {
    const result = await query<InventoryAlert>(
      `SELECT * FROM inventory_alerts
       WHERE acknowledged = FALSE
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return result.rows;
  }
}

export const inventoryRepository = new InventoryRepository();
