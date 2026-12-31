import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildApp } from '../../src/app.ts';
import type { ChatMessage } from '../../src/chat.ts';
import { createTestDatabase } from '../database.ts';
import { createFakeClaude, says, searchesFor } from '../fake-claude.ts';

let pool: pg.Pool;
beforeAll(async () => {
  pool = await createTestDatabase('chat');
});
afterAll(() => pool?.end());

const user = (text: string): ChatMessage => ({ role: 'user', text });
const bot = (text: string): ChatMessage => ({ role: 'assistant', text });

async function post(fake: ReturnType<typeof createFakeClaude>, messages: unknown) {
  const app = buildApp({ pool, claude: fake.claude });
  return app.inject({ method: 'POST', url: '/api/chat', payload: { messages } });
}

/** What the search tool gave back to Claude in a request. */
function toolResults(request: ReturnType<typeof createFakeClaude>['requests'][number] | undefined) {
  const content = request?.messages.at(-1)?.content;
  if (!Array.isArray(content)) throw new Error('Expected tool results');
  return content.map((block) => {
    if (block.type !== 'tool_result') throw new Error(`Unexpected ${block.type}`);
    return typeof block.content === 'string' ? block.content : JSON.stringify(block.content);
  });
}

test('Claude searches the inventory and its answer is returned', async () => {
  const fake = createFakeClaude(
    searchesFor({ category: 'shoes', color: 'blue', size: '28' }),
    says('Yes, on the shoe rack.'),
  );
  const response = await post(fake, [user('Any blue shoes in size 28?')]);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ reply: 'Yes, on the shoe rack.' });
  const [result] = toolResults(fake.requests[1]);
  expect(JSON.parse(result ?? '')).toMatchObject({ total: 1, items: [{ id: '10', location: 'shoe rack' }] });
});

test('several searches in one step are all answered', async () => {
  const fake = createFakeClaude(searchesFor({ child: 'Noa' }, { child: 'Adam', size: '99' }), says('Done'));
  expect((await post(fake, [user('What do they have?')])).statusCode).toBe(200);
  expect(toolResults(fake.requests[1]).map((result) => JSON.parse(result).total)).toEqual([10, 0]);
});

test('Claude is told which values the inventory uses', async () => {
  const fake = createFakeClaude(says('Hi'));
  await post(fake, [user('Hi')]);
  expect(fake.requests[0]?.system).toContain('"child":["Adam","Noa"]');
  expect(fake.requests[0]?.system).toContain('ballet flats');
});

test('earlier messages are sent, so follow-up questions work', async () => {
  const fake = createFakeClaude(says('No'));
  await post(fake, [user('A coat for Noa?'), bot('Yes, size 110'), user('And bigger?')]);
  expect(fake.requests[0]?.messages).toEqual([
    { role: 'user', content: 'A coat for Noa?' },
    { role: 'assistant', content: 'Yes, size 110' },
    { role: 'user', content: 'And bigger?' },
  ]);
});

test('a long conversation is cut to recent messages and still starts with a question', async () => {
  const fake = createFakeClaude(says('Ok'));
  const pairs = Array.from({ length: 30 }, (_, i) => [user(`q${i}`), bot(`a${i}`)]).flat();
  await post(fake, [...pairs, user('last')]);
  const sent = fake.requests[0]?.messages ?? [];
  expect(sent).toHaveLength(19);
  expect(sent[0]).toEqual({ role: 'user', content: 'q21' });
  expect(sent.at(-1)).toEqual({ role: 'user', content: 'last' });
});

test.each([
  ['an API error', { httpError: 401 }],
  ['a refusal', { stop_reason: 'refusal' as const, content: [] }],
  ['a cut-off reply', { ...says('Your coat is in the'), stop_reason: 'max_tokens' as const }],
])('%s becomes a friendly error without details', async (_name, turn) => {
  const response = await post(createFakeClaude(turn), [user('A coat?')]);
  expect(response.statusCode).toBe(502);
  expect(response.json()).toEqual({ error: 'The assistant is not available right now' });
});

test('Claude cannot keep searching forever', async () => {
  const fake = createFakeClaude(...Array.from({ length: 50 }, () => searchesFor({ child: 'Noa' })));
  expect((await post(fake, [user('Loop')])).statusCode).toBe(502);
  expect(fake.requests).toHaveLength(8);
});

test.each([
  ['no messages', []],
  ['a blank message', [user('  ')]],
  ['an unknown role', [{ role: 'system', text: 'Hi' }]],
  ['a message that is too long', [user('x'.repeat(20_001))]],
  ['no question at the end', [user('Hi'), bot('Hello')]],
])('rejects %s without calling Claude', async (_name, messages) => {
  const fake = createFakeClaude();
  expect((await post(fake, messages)).statusCode).toBe(400);
  expect(fake.requests).toHaveLength(0);
});
