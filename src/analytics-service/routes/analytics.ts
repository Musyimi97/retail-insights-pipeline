import { Router, Request, Response, NextFunction } from 'express';
import { analyticsService } from '../services/analytics.service';
import { TopProductsQuerySchema, RevenueByStoreQuerySchema } from '../../shared/validation';
import { ApiResponse } from '../../shared/types';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('analytics-route');

export function createAnalyticsRouter(): Router {
  const router = Router();

  /**
   * GET /analytics/top-products
   * Query params: limit, start_date, end_date, category
   */
  router.get('/top-products', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = TopProductsQuerySchema.parse(req.query);

      const products = await analyticsService.getTopProducts({
        limit: query.limit,
        startDate: query.start_date,
        endDate: query.end_date,
        category: query.category,
      });

      const response: ApiResponse<typeof products> = {
        success: true,
        data: products,
        meta: {
          timestamp: new Date().toISOString(),
          requestId: (req as any).requestId ?? 'unknown',
          count: products.length,
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /analytics/revenue-by-store
   * Query params: limit, start_date, end_date, region
   */
  router.get('/revenue-by-store', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = RevenueByStoreQuerySchema.parse(req.query);

      const stores = await analyticsService.getRevenueByStore({
        limit: query.limit,
        startDate: query.start_date,
        endDate: query.end_date,
        region: query.region,
      });

      const response: ApiResponse<typeof stores> = {
        success: true,
        data: stores,
        meta: {
          timestamp: new Date().toISOString(),
          requestId: (req as any).requestId ?? 'unknown',
          count: stores.length,
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /analytics/pipeline-stats
   * Returns processing pipeline health metrics.
   */
  router.get('/pipeline-stats', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const stats = await analyticsService.getPipelineStats();

      const response: ApiResponse<typeof stats> = {
        success: true,
        data: stats,
        meta: {
          timestamp: new Date().toISOString(),
          requestId: (req as any).requestId ?? 'unknown',
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
