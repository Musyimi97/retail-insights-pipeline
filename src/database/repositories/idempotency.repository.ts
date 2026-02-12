import { PoolClient } from 'pg';
import { query } from '../connection';
import { ProcessedEvent } from '../../shared/types';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('idempotency-repository');

export class IdempotencyRepository {
  /**
   * Check if an event has already been processed.
   */
  async isProcessed(eventId: string): Promise<boolean> {
    const result = await query(
      `SELECT 1 FROM processed_events WHERE event_id = $1 AND status = 'success'`,
      [eventId],
    );
    return (result.rowCount ?? 0) > 0;
  }

  /**
   * Mark an event as successfully processed (within a transaction).
   */
  async markSuccess(eventId: string, client: PoolClient): Promise<void> {
    await client.query(
      `INSERT INTO processed_events (event_id, status, retry_count)
       VALUES ($1, 'success', 0)
       ON CONFLICT (event_id) DO UPDATE SET
         status = 'success',
         processed_at = NOW()`,
      [eventId],
    );
  }

  /**
   * Mark an event as failed with error details.
   */
  async markFailed(
    eventId: string,
    errorMessage: string,
    retryCount: number,
  ): Promise<void> {
    await query(
      `INSERT INTO processed_events (event_id, status, error_message, retry_count)
       VALUES ($1, 'failed', $2, $3)
       ON CONFLICT (event_id) DO UPDATE SET
         status = 'failed',
         error_message = EXCLUDED.error_message,
         retry_count = EXCLUDED.retry_count,
         processed_at = NOW()`,
      [eventId, errorMessage, retryCount],
    );
  }

  /**
   * Get processing stats for monitoring.
   */
  async getStats(): Promise<{ total: number; success: number; failed: number }> {
    const result = await query<{ status: string; count: string }>(
      `SELECT status, COUNT(*) AS count FROM processed_events GROUP BY status`,
    );

    const stats = { total: 0, success: 0, failed: 0 };
    for (const row of result.rows) {
      const count = parseInt(row.count, 10);
      stats.total += count;
      if (row.status === 'success') stats.success = count;
      if (row.status === 'failed') stats.failed = count;
    }

    return stats;
  }

  /**
   * Get failed events for retry consideration.
   */
  async getFailedEvents(limit: number = 100): Promise<ProcessedEvent[]> {
    const result = await query<ProcessedEvent>(
      `SELECT * FROM processed_events
       WHERE status = 'failed'
       ORDER BY processed_at ASC
       LIMIT $1`,
      [limit],
    );
    return result.rows;
  }
}

export const idempotencyRepository = new IdempotencyRepository();
