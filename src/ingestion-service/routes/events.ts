import { Router, Request, Response, NextFunction } from 'express';
import { RetailEventSchema, RetailEventBatchSchema } from '../../shared/validation';
import { IEventQueue } from '../../queue/interface';
import { ApiResponse, RetailEvent } from '../../shared/types';
import { createServiceLogger } from '../../shared/logger';
import { ValidationError } from '../../shared/errors';

const log = createServiceLogger('events-route');

/**
 * Creates event ingestion routes.
 * Dependency-injected with the queue instance for testability.
 */
export function createEventsRouter(queue: IEventQueue): Router {
  const router = Router();

  /**
   * POST /events — Ingest a single retail transaction event.
   */
  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = RetailEventSchema.parse(req.body) as RetailEvent;

      await queue.publish(event);

      const response: ApiResponse<{ event_id: string }> = {
        success: true,
        data: { event_id: event.event_id },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: (req as any).requestId,
        },
      };

      log.info({ eventId: event.event_id, storeId: event.store_id }, 'Event ingested');
      res.status(202).json(response);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /events/batch — Ingest a batch of retail transaction events.
   */
  router.post('/batch', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const events = RetailEventBatchSchema.parse(req.body) as RetailEvent[];

      await queue.publishBatch(events);

      const response: ApiResponse<{ count: number; event_ids: string[] }> = {
        success: true,
        data: {
          count: events.length,
          event_ids: events.map((e) => e.event_id),
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: (req as any).requestId,
          count: events.length,
        },
      };

      log.info({ count: events.length }, 'Batch ingested');
      res.status(202).json(response);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
