import Anthropic from '@anthropic-ai/sdk';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import type pg from 'pg';
import { ask } from './ask.ts';
import { type ChatMessage, chat, UnusableReplyError } from './chat.ts';

export interface AppOptions {
  pool: pg.Pool;
  claude: Anthropic;
  /** Folder with the built web page. Leave it out to serve only the API. */
  webRoot?: string;
  logger?: boolean;
}

const searchBody = {
  type: 'object',
  required: ['question'],
  properties: { question: { type: 'string', maxLength: 500, pattern: '\\S' } },
} as const;

const chatBody = {
  type: 'object',
  required: ['messages'],
  properties: {
    messages: {
      type: 'array',
      minItems: 1,
      maxItems: 200,
      items: {
        type: 'object',
        required: ['role', 'text'],
        properties: {
          role: { enum: ['user', 'assistant'] },
          text: { type: 'string', maxLength: 4000, pattern: '\\S' },
        },
      },
    },
  },
} as const;

/** Builds the app without listening on a port, so tests can call it directly. */
export function buildApp({ pool, claude, webRoot, logger = false }: AppOptions) {
  const app = Fastify({ logger });

  app.setErrorHandler<Error & { statusCode?: number }>((error, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status < 500) return reply.code(status).send({ error: error.message });
    request.log.error(error);
    if (error instanceof Anthropic.AnthropicError || error instanceof UnusableReplyError) {
      return reply.code(502).send({ error: 'The assistant is not available right now' });
    }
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

  app.post<{ Body: { messages: ChatMessage[] } }>(
    '/api/chat',
    { schema: { body: chatBody } },
    async (request, reply) => {
      const { messages } = request.body;
      if (messages.at(-1)?.role !== 'user') {
        return reply.code(400).send({ error: 'The last message must be a question from the user' });
      }
      return { reply: await chat(claude, pool, messages) };
    },
  );

  if (webRoot) app.register(fastifyStatic, { root: webRoot });
  return app;
}
