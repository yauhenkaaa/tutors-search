import pg from 'pg';
import { config } from './config.js';
import { logger } from './logger.js';

const { Pool, types } = pg;

types.setTypeParser(20, (value) => (value == null ? null : Number(value)));
types.setTypeParser(1700, (value) => (value == null ? null : Number(value)));

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: config.poolMax,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  application_name: 'tutor-api',
});

pool.on('error', (err) => {
  logger.error({ err: err.message }, 'pg pool error');
});

export async function query(text, params = [], client) {
  const runner = client ?? pool;
  return runner.query(text, params);
}

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      logger.error({ err: rollbackErr.message }, 'rollback failed');
    }
    throw err;
  } finally {
    client.release();
  }
}
