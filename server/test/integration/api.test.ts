import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildApp } from '../../src/app.ts';
import { createPool } from '../../src/db.ts';
import { createTestDatabase } from '../database.ts';
import { createFakeClaude } from '../fake-claude.ts';

let pool: pg.Pool;
let app: ReturnType<typeof buildApp>;
const search = (payload: object) => app.inject({ method: 'POST', url: '/api/search', payload });

beforeAll(async () => {
  pool = await createTestDatabase('api');
  app = buildApp({ pool, claude: createFakeClaude().claude });
});
afterAll(async () => {
  await app?.close();
  await pool?.end();
});

test('search returns matching items and the filters it used', async () => {
  const response = await search({ question: 'blue shoes size 28' });
  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    filters: { color: 'blue', category: 'shoes', size: '28' },
    total: 1,
    items: [{ child: 'Noa', type: 'ballet flats', location: 'shoe rack' }],
  });
});

test('search with no match is an empty answer, not an error', async () => {
  const response = await search({ question: 'shoes size 99' });
  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ total: 0, items: [] });
});

test.each([[{}], [{ question: '   ' }], [{ question: 'x'.repeat(501) }]])(
  'search rejects a missing, blank or oversized question',
  async (payload) => {
    const response = await search(payload);
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toContain('question');
  },
);

test('health is ok while the database answers', async () => {
  expect((await app.inject('/api/health')).statusCode).toBe(200);
});

test('without a database, health reports it and errors do not leak details', async () => {
  const deadPool = createPool('postgres://user:secret@127.0.0.1:1/none');
  const broken = buildApp({ pool: deadPool, claude: createFakeClaude().claude });
  expect((await broken.inject('/api/health')).statusCode).toBe(503);
  const response = await broken.inject({
    method: 'POST',
    url: '/api/search',
    payload: { question: 'coat' },
  });
  expect(response.statusCode).toBe(500);
  expect(response.json()).toEqual({ error: 'Something went wrong' });
  await broken.close();
  await deadPool.end();
});
