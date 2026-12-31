import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildApp } from '../../src/app.ts';
import { createPool } from '../../src/db.ts';
import { createTestDatabase } from '../database.ts';
import { createFakeClaude } from '../fake-claude.ts';

let pool: pg.Pool;
let app: ReturnType<typeof buildApp>;

beforeAll(async () => {
  pool = await createTestDatabase('api');
  app = buildApp({ pool, claude: createFakeClaude().claude });
});
afterAll(async () => {
  await app?.close();
  await pool?.end();
});

test('health is ok while the database answers', async () => {
  expect((await app.inject('/api/health')).statusCode).toBe(200);
});

test('without a database, health reports it and errors do not leak details', async () => {
  const deadPool = createPool('postgres://user:secret@127.0.0.1:1/none');
  const broken = buildApp({ pool: deadPool, claude: createFakeClaude().claude });
  expect((await broken.inject('/api/health')).statusCode).toBe(503);
  const response = await broken.inject({
    method: 'POST',
    url: '/api/chat',
    payload: { messages: [{ role: 'user', text: 'coat' }] },
  });
  expect(response.statusCode).toBe(500);
  expect(response.json()).toEqual({ error: 'Something went wrong' });
  await broken.close();
  await deadPool.end();
});
