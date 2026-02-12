import { salesRepository } from '../../database/repositories';
import { idempotencyRepository } from '../../database/repositories';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('analytics-service');

export interface AnalyticsQuery {
  limit: number;
  startDate?: string;
  endDate?: string;
}

export interface TopProductsQuery extends AnalyticsQuery {
  category?: string;
}

export interface RevenueByStoreQuery extends AnalyticsQuery {
  region?: string;
}

/**
 * Analytics service layer — encapsulates business logic
 * for analytical queries against the data warehouse.
 */
export class AnalyticsService {
  /**
   * Get top-selling products ranked by revenue.
   */
  async getTopProducts(query: TopProductsQuery) {
    log.info({ query }, 'Fetching top products');

    const products = await salesRepository.getTopProducts({
      limit: query.limit,
      startDate: query.startDate,
      endDate: query.endDate,
      category: query.category,
    });

    return products.map((p) => ({
      ...p,
      total_quantity: Number(p.total_quantity),
      total_revenue: Number(p.total_revenue),
    }));
  }

  /**
   * Get revenue breakdown by store.
   */
  async getRevenueByStore(query: RevenueByStoreQuery) {
    log.info({ query }, 'Fetching revenue by store');

    const stores = await salesRepository.getRevenueByStore({
      limit: query.limit,
      startDate: query.startDate,
      endDate: query.endDate,
      region: query.region,
    });

    return stores.map((s) => ({
      ...s,
      total_revenue: Number(s.total_revenue),
      total_transactions: Number(s.total_transactions),
      avg_transaction_value: Number(s.avg_transaction_value),
    }));
  }

  /**
   * Get processing pipeline statistics.
   */
  async getPipelineStats() {
    const stats = await idempotencyRepository.getStats();
    return {
      events_processed: stats.success,
      events_failed: stats.failed,
      events_total: stats.total,
      success_rate: stats.total > 0
        ? ((stats.success / stats.total) * 100).toFixed(2) + '%'
        : 'N/A',
    };
  }
}

export const analyticsService = new AnalyticsService();
