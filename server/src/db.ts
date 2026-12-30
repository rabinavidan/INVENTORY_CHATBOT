import { readFile } from 'node:fs/promises';
import pg from 'pg';

// Matches docker-compose.yml, so local development needs no configuration.
const LOCAL_DATABASE_URL = 'postgres://inventory:inventory@127.0.0.1:5433/inventory';

export function createPool(connectionString = process.env.DATABASE_URL ?? LOCAL_DATABASE_URL) {
  return new pg.Pool({ connectionString });
}

export async function applySchema(pool: pg.Pool) {
  await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
}
