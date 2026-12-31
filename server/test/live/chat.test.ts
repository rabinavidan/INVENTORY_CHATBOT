import Anthropic from '@anthropic-ai/sdk';
import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type ChatMessage, chat } from '../../src/chat.ts';
import { createTestDatabase } from '../database.ts';

// Real questions to the real Claude about the sample inventory.
const claude = new Anthropic();
let pool: pg.Pool;
beforeAll(async () => {
  pool = await createTestDatabase('live');
});
afterAll(() => pool?.end());

/** Asks the questions one after another in a single conversation and returns the last answer. */
async function converse(...questions: string[]) {
  const messages: ChatMessage[] = [];
  for (const text of questions) {
    messages.push({ role: 'user', text });
    messages.push({ role: 'assistant', text: await chat(claude, pool, messages) });
  }
  console.log(messages.map(({ role, text }) => `${role === 'user' ? 'Q' : 'A'}: ${text}`).join('\n'));
  return messages.at(-1)?.text ?? '';
}

test.concurrent.each<[string, string[], RegExp[], RegExp?]>([
  ['exact size and color', ['Do we have blue shoes in size 28?'], [/ballet flats/i, /shoe rack/i]],
  ['a loose description', ['It is raining, what can Noa wear on her feet?'], [/boots/i, /balcony/i]],
  ['a follow-up', ['Does Noa have a coat?', 'And Adam?'], [/ski|Columbia|black/i, /134/]],
  ['an amount', ['How many t-shirts does Adam have?'], [/\b3\b|three/i]],
  ['something they do not own', ['Where is the yellow raincoat in size 92?'], [/no|n't/i], /\byes\b/i],
  ['Hebrew', ['איפה המעיל של נועה?'], [/[א-ת]/, /110|כחול/]],
  ['Hebrew with a color and size', ['יש נעליים כחולות במידה 28?'], [/[א-ת]/, /נוע/]],
  ['an unrelated question', ['Write a poem about the stock market'], [/cloth|shoe|wardrobe/i]],
])('%s', async (_name, questions, expected, forbidden) => {
  const answer = await converse(...questions);
  for (const pattern of expected) expect(answer).toMatch(pattern);
  if (forbidden) expect(answer).not.toMatch(forbidden);
});
