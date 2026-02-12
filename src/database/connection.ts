import { Pool, PoolConfig, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { config } from '../config';
import { createServiceLogger } from '../shared/logger';
import { DatabaseError } from '../shared/errors';

const log = createServiceLogger('database');

let pool: Pool | null = null;

function getPoolConfig(): PoolConfig {
  return {
    host: config.database.host,
    port: config.database.port,
    database: config.database.name,
    user: config.database.user,
    password: config.database.password,
    min: config.database.poolMin,
    max: config.database.poolMax,
    ssl: config.database.ssl ? { rejectUnauthorized: false } : false,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 30_000,
  };
}

/**
 * Get or create the connection pool (singleton).
 */
export function getPool(): Pool {
  if (!pool) {
    const poolConfig = getPoolConfig();
    pool = new Pool(poolConfig);

    pool.on('error', (err) => {
      log.error({ err }, 'Unexpected pool error on idle client');
    });

    pool.on('connect', () => {
      log.debug('New client connected to pool');
    });

    log.info(
      { host: poolConfig.host, database: poolConfig.database },
      'Database pool initialized',
    );
  }
  return pool;
}

/**
 * Execute a single query against the pool.
 */
export async function query<T extends QueryResultRow = any>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  const start = Date.now();
  try {
    const result = await getPool().query<T>(text, params);
    const duration = Date.now() - start;
    log.debug({ query: text.substring(0, 80), duration, rows: result.rowCount }, 'Query executed');
    return result;
  } catch (err) {
    const duration = Date.now() - start;
    log.error({ query: text.substring(0, 80), duration, err }, 'Query failed');
    throw new DatabaseError('Database query failed', { query: text.substring(0, 80) });
  }
}

/**
 * Execute operations within a transaction.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    log.error({ err }, 'Transaction rolled back');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Health check — verifies connectivity.
 */
export async function checkHealth(): Promise<boolean> {
  try {
    const result = await query('SELECT 1 AS ok');
    return result.rows.length > 0;
  } catch {
    return false;
  }
}

/**
 * Graceful pool shutdown.
 */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    log.info('Database pool closed');
  }
}
