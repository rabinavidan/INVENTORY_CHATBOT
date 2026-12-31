import { readFile } from 'node:fs/promises';
import pg from 'pg';

// Matches docker-compose.yml, so local development needs no configuration.
const LOCAL_DATABASE_URL = 'postgres://inventory:inventory@127.0.0.1:5433/inventory';

export function createPool(connectionString = process.env.DATABASE_URL ?? LOCAL_DATABASE_URL) {
  const pool = new pg.Pool({ connectionString });
  // Hosted databases close idle connections. Without a listener that would stop the whole server, while the
  // pool simply opens a new connection for the next query.
  pool.on('error', (error) => console.error('Idle database connection lost:', error.message));
  return pool;
}

export async function applySchema(pool: pg.Pool) {
  await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
}
