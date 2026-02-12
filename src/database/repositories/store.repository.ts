import { PoolClient } from 'pg';
import { query } from '../connection';
import { DimStore } from '../../shared/types';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('store-repository');

export class StoreRepository {
  /**
   * Find or create a store dimension record.
   * Returns the surrogate key (store_key).
   */
  async findOrCreate(storeId: string, client?: PoolClient): Promise<number> {
    const executor = client ?? { query: (text: string, params?: unknown[]) => query(text, params) };

    const result = await executor.query(
      `INSERT INTO dim_store (store_id)
       VALUES ($1)
       ON CONFLICT (store_id) DO UPDATE SET updated_at = NOW()
       RETURNING store_key`,
      [storeId],
    );

    return result.rows[0].store_key;
  }

  /**
   * Find a store by its business key.
   */
  async findByStoreId(storeId: string): Promise<DimStore | null> {
    const result = await query<DimStore>(
      'SELECT * FROM dim_store WHERE store_id = $1',
      [storeId],
    );
    return result.rows[0] ?? null;
  }

  /**
   * Get all stores.
   */
  async findAll(): Promise<DimStore[]> {
    const result = await query<DimStore>(
      'SELECT * FROM dim_store ORDER BY store_name',
    );
    return result.rows;
  }
}

export const storeRepository = new StoreRepository();
