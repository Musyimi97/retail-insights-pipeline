import dotenv from 'dotenv';

dotenv.config();

function requireEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function numericEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined) return fallback;
  const parsed = parseInt(raw, 10);
  if (isNaN(parsed)) {
    throw new Error(`Environment variable ${key} must be a number, got: ${raw}`);
  }
  return parsed;
}

function booleanEnv(key: string, fallback: boolean): boolean {
  const raw = process.env[key];
  if (raw === undefined) return fallback;
  return raw === 'true' || raw === '1';
}

export const config = {
  env: optionalEnv('NODE_ENV', 'development'),
  logLevel: optionalEnv('LOG_LEVEL', 'info'),

  ingestion: {
    port: numericEnv('INGESTION_PORT', 3001),
    host: optionalEnv('INGESTION_HOST', '0.0.0.0'),
  },

  analytics: {
    port: numericEnv('ANALYTICS_PORT', 3002),
    host: optionalEnv('ANALYTICS_HOST', '0.0.0.0'),
  },

  database: {
    host: requireEnv('DB_HOST', 'localhost'),
    port: numericEnv('DB_PORT', 5432),
    name: requireEnv('DB_NAME', 'retail_warehouse'),
    user: requireEnv('DB_USER', 'retail_user'),
    password: requireEnv('DB_PASSWORD', 'retail_secret'),
    poolMin: numericEnv('DB_POOL_MIN', 2),
    poolMax: numericEnv('DB_POOL_MAX', 10),
    ssl: booleanEnv('DB_SSL', false),
  },

  redis: {
    host: optionalEnv('REDIS_HOST', 'localhost'),
    port: numericEnv('REDIS_PORT', 6379),
    password: optionalEnv('REDIS_PASSWORD', ''),
  },

  queue: {
    type: optionalEnv('QUEUE_TYPE', 'bullmq') as 'bullmq' | 'in-memory',
    name: optionalEnv('QUEUE_NAME', 'retail-events'),
    concurrency: numericEnv('QUEUE_CONCURRENCY', 5),
    maxRetries: numericEnv('QUEUE_MAX_RETRIES', 3),
    retryDelayMs: numericEnv('QUEUE_RETRY_DELAY_MS', 1000),
  },

  worker: {
    batchSize: numericEnv('WORKER_BATCH_SIZE', 100),
    pollIntervalMs: numericEnv('WORKER_POLL_INTERVAL_MS', 1000),
    inventoryAlertThreshold: numericEnv('INVENTORY_ALERT_THRESHOLD', 10),
  },
} as const;

export type AppConfig = typeof config;
