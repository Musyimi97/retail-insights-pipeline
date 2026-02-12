import { PoolClient } from 'pg';
import { query } from '../connection';
import { FactSale } from '../../shared/types';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('sales-repository');

export interface InsertSaleParams {
  eventId: string;
  storeKey: number;
  productKey: number;
  timeKey: number;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
}

export class SalesRepository {
  /**
   * Insert a fact sale record within a transaction.
   */
  async insert(params: InsertSaleParams, client: PoolClient): Promise<number> {
    const result = await client.query(
      `INSERT INTO fact_sales (event_id, store_key, product_key, time_key, quantity, unit_price, total_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING sale_id`,
      [
        params.eventId,
        params.storeKey,
        params.productKey,
        params.timeKey,
        params.quantity,
        params.unitPrice,
        params.totalAmount,
      ],
    );

    return result.rows[0].sale_id;
  }

  /**
   * Upsert a daily aggregation record.
   */
  async upsertDailyAggregation(
    storeKey: number,
    productKey: number,
    saleDate: string,
    quantity: number,
    revenue: number,
    client: PoolClient,
  ): Promise<void> {
    await client.query(
      `INSERT INTO agg_daily_revenue (store_key, product_key, sale_date, total_quantity, total_revenue, transaction_count)
       VALUES ($1, $2, $3, $4, $5, 1)
       ON CONFLICT (store_key, product_key, sale_date)
       DO UPDATE SET
         total_quantity = agg_daily_revenue.total_quantity + EXCLUDED.total_quantity,
         total_revenue = agg_daily_revenue.total_revenue + EXCLUDED.total_revenue,
         transaction_count = agg_daily_revenue.transaction_count + 1,
         updated_at = NOW()`,
      [storeKey, productKey, saleDate, quantity, revenue],
    );
  }

  /**
   * Get top products by total revenue.
   */
  async getTopProducts(options: {
    limit: number;
    startDate?: string;
    endDate?: string;
    category?: string;
  }): Promise<Record<string, unknown>[]> {
    let whereClause = 'WHERE 1=1';
    const params: unknown[] = [];
    let paramIndex = 1;

    if (options.startDate) {
      whereClause += ` AND dt.full_date >= $${paramIndex}`;
      params.push(options.startDate);
      paramIndex++;
    }

    if (options.endDate) {
      whereClause += ` AND dt.full_date <= $${paramIndex}`;
      params.push(options.endDate);
      paramIndex++;
    }

    if (options.category) {
      whereClause += ` AND dp.category = $${paramIndex}`;
      params.push(options.category);
      paramIndex++;
    }

    params.push(options.limit);

    const result = await query(
      `SELECT
         dp.product_id,
         dp.product_name,
         dp.category,
         SUM(fs.quantity) AS total_quantity,
         SUM(fs.total_amount) AS total_revenue
       FROM fact_sales fs
       JOIN dim_product dp ON fs.product_key = dp.product_key
       JOIN dim_time dt ON fs.time_key = dt.time_key
       ${whereClause}
       GROUP BY dp.product_id, dp.product_name, dp.category
       ORDER BY total_revenue DESC
       LIMIT $${paramIndex}`,
      params,
    );

    return result.rows;
  }

  /**
   * Get revenue aggregated by store.
   */
  async getRevenueByStore(options: {
    limit: number;
    startDate?: string;
    endDate?: string;
    region?: string;
  }): Promise<Record<string, unknown>[]> {
    let whereClause = 'WHERE 1=1';
    const params: unknown[] = [];
    let paramIndex = 1;

    if (options.startDate) {
      whereClause += ` AND dt.full_date >= $${paramIndex}`;
      params.push(options.startDate);
      paramIndex++;
    }

    if (options.endDate) {
      whereClause += ` AND dt.full_date <= $${paramIndex}`;
      params.push(options.endDate);
      paramIndex++;
    }

    if (options.region) {
      whereClause += ` AND ds.region = $${paramIndex}`;
      params.push(options.region);
      paramIndex++;
    }

    params.push(options.limit);

    const result = await query(
      `SELECT
         ds.store_id,
         ds.store_name,
         ds.region,
         SUM(fs.total_amount) AS total_revenue,
         COUNT(fs.sale_id) AS total_transactions,
         ROUND(AVG(fs.total_amount), 2) AS avg_transaction_value
       FROM fact_sales fs
       JOIN dim_store ds ON fs.store_key = ds.store_key
       JOIN dim_time dt ON fs.time_key = dt.time_key
       ${whereClause}
       GROUP BY ds.store_id, ds.store_name, ds.region
       ORDER BY total_revenue DESC
       LIMIT $${paramIndex}`,
      params,
    );

    return result.rows;
  }
}

export const salesRepository = new SalesRepository();
