import { readFile } from 'node:fs/promises';
import type pg from 'pg';
import { afterAll, beforeEach, expect, test } from 'vitest';
import { buildApp } from '../../src/app.ts';
import { FamilyLogin } from '../../src/auth.ts';
import { replaceInventory, searchItems } from '../../src/inventory.ts';
import { createTestDatabase, sampleItems } from '../database.ts';
import { createFakeClaude, says } from '../fake-claude.ts';

const PASSWORD = 'correct horse';
const HEADER = 'id,child,category,type,size,color,season,brand,location,quantity,notes';
const question = { messages: [{ role: 'user', text: 'A coat?' }] };

const pool: pg.Pool = await createTestDatabase('online');
afterAll(() => pool.end());
beforeEach(async () => {
  await pool.query('DELETE FROM usage');
});

function start(dailyQuestions?: number) {
  const { claude, requests } = createFakeClaude(says('Yes.'), says('Yes.'), says('Yes.'));
  const app = buildApp({ pool, claude, login: new FamilyLogin(PASSWORD), dailyQuestions });
  return { app, requests };
}
type App = ReturnType<typeof start>['app'];

const signIn = (app: App, password = PASSWORD) =>
  app.inject({ method: 'POST', url: '/api/login', payload: { password } });

async function sessionOf(app: App) {
  return { session: (await signIn(app)).cookies[0]?.value ?? '' };
}

const upload = (app: App, payload: string | Buffer, cookies = {}, type = 'text/csv') =>
  app.inject({ method: 'PUT', url: '/api/inventory', headers: { 'content-type': type }, payload, cookies });

const countItems = async () => (await searchItems(pool, {})).total;

test('without signing in, nobody can ask or change anything', async () => {
  const { app, requests } = start();
  const chat = { method: 'POST', url: '/api/chat', payload: question } as const;
  expect((await app.inject(chat)).statusCode).toBe(401);
  expect((await app.inject({ ...chat, cookies: { session: '9999999999999.x' } })).statusCode).toBe(401);
  expect((await upload(app, `${HEADER}\n`)).statusCode).toBe(401);
  expect((await app.inject('/api/session')).json()).toEqual({ signedIn: false });
  expect(requests).toHaveLength(0);
});

test('the family password opens the chat', async () => {
  const { app } = start();
  const wrong = await signIn(app, 'guess');
  expect(wrong.statusCode).toBe(401);
  expect(wrong.cookies).toHaveLength(0);

  const response = await signIn(app);
  expect(response.statusCode).toBe(204);
  // At home, over plain HTTP, phones would refuse a cookie that is marked secure.
  expect(response.cookies[0]).toMatchObject({ httpOnly: true });
  expect(response.cookies[0]).not.toHaveProperty('secure');
  const https = await app.inject({
    method: 'POST',
    url: '/api/login',
    headers: { 'x-forwarded-proto': 'https' },
    payload: { password: PASSWORD },
  });
  expect(https.cookies[0]).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict' });

  const cookies = await sessionOf(app);
  expect((await app.inject({ url: '/api/session', cookies })).json()).toEqual({ signedIn: true });
  const answer = await app.inject({ method: 'POST', url: '/api/chat', payload: question, cookies });
  expect(answer.json()).toEqual({ reply: 'Yes.' });
});

test('too many wrong passwords lock the sign-in', async () => {
  const { app } = start();
  for (let i = 0; i < 20; i++) await signIn(app, 'guess');
  expect((await signIn(app)).statusCode).toBe(429);
});

test('the daily limit stops questions before they reach Claude', async () => {
  const { app, requests } = start(2);
  const cookies = await sessionOf(app);
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    statuses.push(
      (await app.inject({ method: 'POST', url: '/api/chat', payload: question, cookies })).statusCode,
    );
  }
  expect(statuses).toEqual([200, 200, 429]);
  expect(requests).toHaveLength(2);

  await pool.query('UPDATE usage SET day = day - 1');
  const nextDay = await app.inject({ method: 'POST', url: '/api/chat', payload: question, cookies });
  expect(nextDay.statusCode).toBe(200);
});

test('a limit of zero turns questions off', async () => {
  const { app } = start(0);
  const cookies = await sessionOf(app);
  const response = await app.inject({ method: 'POST', url: '/api/chat', payload: question, cookies });
  expect(response.statusCode).toBe(429);
});

test('an uploaded CSV replaces the inventory', async () => {
  const { app } = start();
  const cookies = await sessionOf(app);
  const row = '1,Noa,clothes,hat,52,green,winter,,drawer,1,';
  const response = await upload(app, `${HEADER}\n${row}\n`, cookies);
  expect(response.json()).toEqual({ count: 1 });
  const { items } = await searchItems(pool, {});
  expect(items.map((item) => item.type)).toEqual(['hat']);

  const sample = await readFile(new URL('../../../data/sample-inventory.csv', import.meta.url));
  // Two at once, as when someone taps twice.
  const both = await Promise.all([upload(app, sample, cookies), upload(app, sample, cookies)]);
  expect(both.map((result) => result.statusCode)).toEqual([200, 200]);
  expect(await countItems()).toBe(20);
});

test('a bad file changes nothing and says what to fix', async () => {
  await replaceInventory(pool, await sampleItems());
  const { app } = start();
  const cookies = await sessionOf(app);
  const badRow = await upload(app, `${HEADER}\n1,Noa,toys,hat,52,green,winter,,drawer,1,\n`, cookies);
  expect(badRow.statusCode).toBe(400);
  expect(badRow.json().error).toContain('Line 2, category');
  expect((await upload(app, `${HEADER}\n1,Noa\n`, cookies)).statusCode).toBe(400);
  expect((await upload(app, Buffer.alloc(300 * 1024, 'x'), cookies)).statusCode).toBe(413);
  expect((await upload(app, '{}', cookies, 'application/json')).statusCode).toBe(415);
  expect(await countItems()).toBe(20);
});
