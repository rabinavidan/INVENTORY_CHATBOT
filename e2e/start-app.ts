import { fileURLToPath } from 'node:url';
import { buildApp } from '../server/src/app.ts';
import { createTestDatabase } from '../server/test/database.ts';

// The same app and web build that run in production, on a throwaway database.
const pool = await createTestDatabase('e2e');
const webRoot = fileURLToPath(new URL('../web/dist', import.meta.url));
await buildApp({ pool, webRoot }).listen({ port: Number(process.env.PORT) });
