import { config } from './config';
import { createEventQueue, IEventQueue } from './queue';
import { startIngestionServer } from './ingestion-service/server';
import { startAnalyticsServer } from './analytics-service/server';
import { startWorker } from './processing-worker/worker';
import { closePool, checkHealth } from './database/connection';
import { createServiceLogger } from './shared/logger';

const log = createServiceLogger('main');

let queue: IEventQueue | null = null;

/**
 * Bootstrap all services:
 * 1. Verify database connectivity
 * 2. Initialize queue
 * 3. Start the processing worker
 * 4. Start the ingestion HTTP server
 * 5. Start the analytics HTTP server
 */
async function bootstrap(): Promise<void> {
  log.info({ env: config.env }, 'Starting Retail Insights Platform...');

  // ========================
  // Database readiness check
  // ========================
  const maxRetries = 10;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const healthy = await checkHealth();
    if (healthy) {
      log.info('Database connection verified');
      break;
    }

    if (attempt === maxRetries) {
      throw new Error('Database not reachable after maximum retries');
    }

    log.warn({ attempt, maxRetries }, 'Database not ready, retrying...');
    await new Promise((r) => setTimeout(r, 2000));
  }

  // ========================
  // Initialize Queue
  // ========================
  queue = createEventQueue();
  log.info({ queueType: config.queue.type }, 'Queue initialized');

  // ========================
  // Start Worker
  // ========================
  await startWorker(queue);

  // ========================
  // Start HTTP Servers
  // ========================
  await startIngestionServer(queue);
  await startAnalyticsServer();

  log.info('All services started successfully');
  log.info(`  Ingestion: http://${config.ingestion.host}:${config.ingestion.port}`);
  log.info(`  Analytics: http://${config.analytics.host}:${config.analytics.port}`);
}

/**
 * Graceful shutdown handler.
 */
async function shutdown(signal: string): Promise<void> {
  log.info({ signal }, 'Shutdown signal received');

  try {
    if (queue) {
      await queue.close();
      log.info('Queue closed');
    }

    await closePool();
    log.info('Database pool closed');

    process.exit(0);
  } catch (err) {
    log.error({ err }, 'Error during shutdown');
    process.exit(1);
  }
}

// Register signal handlers
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Global unhandled rejection handler
process.on('unhandledRejection', (reason, promise) => {
  log.error({ reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (err) => {
  log.fatal({ err }, 'Uncaught exception — shutting down');
  process.exit(1);
});

// Start
bootstrap().catch((err) => {
  log.fatal({ err }, 'Failed to start application');
  process.exit(1);
});
