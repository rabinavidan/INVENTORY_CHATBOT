import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { buildApp } from './app.ts';
import { applySchema, createPool } from './db.ts';

const webRoot = fileURLToPath(new URL('../../web/dist', import.meta.url));

const pool = createPool();
await applySchema(pool);
const app = buildApp({
  pool,
  // Reads ANTHROPIC_API_KEY. Without a key only the chat fails, and search keeps working.
  claude: new Anthropic(),
  webRoot: existsSync(webRoot) ? webRoot : undefined,
  logger: true,
});
app.addHook('onClose', () => pool.end());
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => app.close());

await app.listen({ port: Number(process.env.PORT ?? 4000), host: process.env.HOST ?? '127.0.0.1' });
