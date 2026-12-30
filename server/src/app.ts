import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import type pg from 'pg';
import { ask } from './ask.ts';

export interface AppOptions {
  pool: pg.Pool;
  /** Folder with the built web page. Leave it out to serve only the API. */
  webRoot?: string;
  logger?: boolean;
}

const searchBody = {
  type: 'object',
  required: ['question'],
  properties: { question: { type: 'string', maxLength: 500, pattern: '\\S' } },
} as const;

/** Builds the app without listening on a port, so tests can call it directly. */
export function buildApp({ pool, webRoot, logger = false }: AppOptions) {
  const app = Fastify({ logger });

  app.setErrorHandler<Error & { statusCode?: number }>((error, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status < 500) return reply.code(status).send({ error: error.message });
    request.log.error(error);
    return reply.code(500).send({ error: 'Something went wrong' });
  });

  app.get('/api/health', async (_request, reply) => {
    try {
      await pool.query('SELECT 1');
      return { status: 'ok' };
    } catch {
      return reply.code(503).send({ status: 'database unavailable' });
    }
  });

  app.post<{ Body: { question: string } }>('/api/search', { schema: { body: searchBody } }, (request) =>
    ask(pool, request.body.question),
  );

  if (webRoot) app.register(fastifyStatic, { root: webRoot });
  return app;
}
