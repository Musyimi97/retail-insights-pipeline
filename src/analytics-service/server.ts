import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { config } from '../config';
import { createAnalyticsRouter } from './routes/analytics';
import { errorHandler } from '../ingestion-service/middleware/error-handler';
import { requestContext } from '../ingestion-service/middleware/request-context';
import { createServiceLogger } from '../shared/logger';
import { checkHealth as dbHealthCheck } from '../database/connection';

const log = createServiceLogger('analytics-server');

export function createAnalyticsServer(): Application {
  const app = express();

  // ========================
  // Global Middleware
  // ========================
  app.use(helmet());
  app.use(cors());
  app.use(compression());
  app.use(express.json());
  app.use(requestContext);

  // ========================
  // Health Check
  // ========================
  app.get('/health', async (_req, res) => {
    const dbOk = await dbHealthCheck();

    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'healthy' : 'degraded',
      service: 'analytics-service',
      timestamp: new Date().toISOString(),
      checks: {
        database: dbOk ? 'up' : 'down',
      },
    });
  });

  // ========================
  // Routes
  // ========================
  app.use('/analytics', createAnalyticsRouter());

  // ========================
  // Error Handling
  // ========================
  app.use(errorHandler);

  return app;
}

/**
 * Start the analytics HTTP server.
 */
export function startAnalyticsServer(): Promise<ReturnType<Application['listen']>> {
  return new Promise((resolve) => {
    const app = createAnalyticsServer();
    const server = app.listen(config.analytics.port, config.analytics.host, () => {
      log.info(
        { port: config.analytics.port, host: config.analytics.host },
        'Analytics service started',
      );
      resolve(server);
    });
  });
}
