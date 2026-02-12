import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { config } from '../config';
import { IEventQueue } from '../queue/interface';
import { createEventsRouter } from './routes/events';
import { errorHandler } from './middleware/error-handler';
import { requestContext } from './middleware/request-context';
import { createServiceLogger } from '../shared/logger';
import { checkHealth as dbHealthCheck } from '../database/connection';

const log = createServiceLogger('ingestion-server');

export function createIngestionServer(queue: IEventQueue): Application {
  const app = express();

  // ========================
  // Global Middleware
  // ========================
  app.use(helmet());
  app.use(cors());
  app.use(compression());
  app.use(express.json({ limit: '5mb' }));
  app.use(requestContext);

  // ========================
  // Health Checks
  // ========================
  app.get('/health', async (_req, res) => {
    const [dbOk, queueOk] = await Promise.all([
      dbHealthCheck(),
      queue.isHealthy(),
    ]);

    const status = dbOk && queueOk ? 'healthy' : 'degraded';
    const statusCode = dbOk && queueOk ? 200 : 503;

    res.status(statusCode).json({
      status,
      service: 'ingestion-service',
      timestamp: new Date().toISOString(),
      checks: {
        database: dbOk ? 'up' : 'down',
        queue: queueOk ? 'up' : 'down',
      },
    });
  });

  app.get('/ready', async (_req, res) => {
    const dbOk = await dbHealthCheck();
    const queueOk = await queue.isHealthy();

    if (dbOk && queueOk) {
      res.status(200).json({ ready: true });
    } else {
      res.status(503).json({ ready: false });
    }
  });

  // ========================
  // Routes
  // ========================
  app.use('/events', createEventsRouter(queue));

  // ========================
  // Error Handling
  // ========================
  app.use(errorHandler);

  return app;
}

/**
 * Start the ingestion HTTP server.
 */
export function startIngestionServer(queue: IEventQueue): Promise<ReturnType<Application['listen']>> {
  return new Promise((resolve) => {
    const app = createIngestionServer(queue);
    const server = app.listen(config.ingestion.port, config.ingestion.host, () => {
      log.info(
        { port: config.ingestion.port, host: config.ingestion.host },
        'Ingestion service started',
      );
      resolve(server);
    });
  });
}
