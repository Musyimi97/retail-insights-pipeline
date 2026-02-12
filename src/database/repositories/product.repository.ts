import { PoolClient } from 'pg';
import { query } from '../connection';
import { DimProduct } from '../../shared/types';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('product-repository');

export class ProductRepository {
  /**
   * Find or create a product dimension record.
   * Returns the surrogate key (product_key).
   */
  async findOrCreate(productId: string, client?: PoolClient): Promise<number> {
    const executor = client ?? { query: (text: string, params?: unknown[]) => query(text, params) };

    const result = await executor.query(
      `INSERT INTO dim_product (product_id)
       VALUES ($1)
       ON CONFLICT (product_id) DO UPDATE SET updated_at = NOW()
       RETURNING product_key`,
      [productId],
    );

    return result.rows[0].product_key;
  }

  /**
   * Find a product by its business key.
   */
  async findByProductId(productId: string): Promise<DimProduct | null> {
    const result = await query<DimProduct>(
      'SELECT * FROM dim_product WHERE product_id = $1',
      [productId],
    );
    return result.rows[0] ?? null;
  }

  /**
   * Get all products, optionally filtered by category.
   */
  async findAll(category?: string): Promise<DimProduct[]> {
    if (category) {
      const result = await query<DimProduct>(
        'SELECT * FROM dim_product WHERE category = $1 ORDER BY product_name',
        [category],
      );
      return result.rows;
    }

    const result = await query<DimProduct>(
      'SELECT * FROM dim_product ORDER BY product_name',
    );
    return result.rows;
  }
}

export const productRepository = new ProductRepository();
