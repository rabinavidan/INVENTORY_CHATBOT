import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { buildApp } from './app.ts';
import { FamilyLogin } from './auth.ts';
import { applySchema, createPool } from './db.ts';
import { embed } from './embeddings.ts';

const { APP_PASSWORD, DAILY_QUESTIONS = '100', HOST = '127.0.0.1', PORT = '4000' } = process.env;
if (!APP_PASSWORD && HOST !== '127.0.0.1') {
  throw new Error('Set APP_PASSWORD. Without it, the server only runs on this computer.');
}
const dailyQuestions = Number(DAILY_QUESTIONS);
if (!Number.isInteger(dailyQuestions)) throw new Error('DAILY_QUESTIONS must be a whole number');

const webRoot = fileURLToPath(new URL('../../web/dist', import.meta.url));

const pool = createPool();
await applySchema(pool);
const app = buildApp({
  pool,
  // Reads ANTHROPIC_API_KEY. Without a key only the chat fails.
  claude: new Anthropic(),
  login: APP_PASSWORD ? new FamilyLogin(APP_PASSWORD) : undefined,
  dailyQuestions,
  webRoot: existsSync(webRoot) ? webRoot : undefined,
  logger: true,
});
app.addHook('onClose', () => pool.end());
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => app.close());

await app.listen({ port: Number(PORT), host: HOST });

// Load the model now, so that the first question does not wait for it.
embed(['warm up']).catch((error) => app.log.error(error));
