import { PoolClient } from 'pg';
import { query } from '../connection';
import { createServiceLogger } from '../../shared/logger';

const log = createServiceLogger('time-repository');

export class TimeRepository {
  /**
   * Find or create a time dimension record based on a timestamp.
   * Returns the surrogate key (time_key).
   */
  async findOrCreate(timestamp: string, client?: PoolClient): Promise<number> {
    const executor = client ?? { query: (text: string, params?: unknown[]) => query(text, params) };
    const date = new Date(timestamp);

    const fullDate = date.toISOString().split('T')[0];
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const quarter = Math.ceil(month / 3);
    const day = date.getUTCDate();
    const dayOfWeek = date.getUTCDay();
    const hour = date.getUTCHours();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    const result = await executor.query(
      `INSERT INTO dim_time (full_date, year, quarter, month, day, day_of_week, hour, is_weekend)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (full_date, hour) DO UPDATE SET full_date = EXCLUDED.full_date
       RETURNING time_key`,
      [fullDate, year, quarter, month, day, dayOfWeek, hour, isWeekend],
    );

    return result.rows[0].time_key;
  }
}

export const timeRepository = new TimeRepository();
