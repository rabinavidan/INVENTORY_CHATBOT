import { fileURLToPath } from 'node:url';
import { buildApp } from '../server/src/app.ts';
import { FamilyLogin } from '../server/src/auth.ts';
import type { Item } from '../server/src/csv.ts';
import { createTestDatabase } from '../server/test/database.ts';
import { createClaudeWith, says, searchesFor } from '../server/test/fake-claude.ts';

// The same app and web build that run in production, on a throwaway database. Only Claude is fake:
// it searches for the question as typed, then lists the three best results.
const claude = createClaudeWith(({ messages }) => {
  const content = messages.at(-1)?.content;
  if (typeof content === 'string') return searchesFor({ query: content });
  const results = content?.[0];
  if (results?.type !== 'tool_result') throw new Error('Expected search results');
  const text = typeof results.content === 'string' ? results.content : JSON.stringify(results.content);
  const { items } = JSON.parse(text) as { items: Item[] };
  return says(
    items
      .slice(0, 3)
      .map((item) => `${item.type}: ${item.location}`)
      .join('\n'),
  );
});

const pool = await createTestDatabase('e2e');
const webRoot = fileURLToPath(new URL('../web/dist', import.meta.url));
const login = new FamilyLogin('e2e family password');
await buildApp({ pool, claude, login, dailyQuestions: 1000, webRoot }).listen({
  port: Number(process.env.PORT),
});
