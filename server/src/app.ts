import Anthropic from '@anthropic-ai/sdk';
import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import type pg from 'pg';
import { type FamilyLogin, SESSION_SECONDS } from './auth.ts';
import { type ChatMessage, chat, UnusableReplyError } from './chat.ts';
import { InvalidInventoryError, parseInventory } from './csv.ts';
import { replaceInventory } from './inventory.ts';
import { countQuestion } from './usage.ts';

export interface AppOptions {
  pool: pg.Pool;
  claude: Anthropic;
  /** Leave it out only on your own computer: then anyone who can reach the server can use it. */
  login?: FamilyLogin;
  /** Every question costs money. */
  dailyQuestions?: number;
  /** Folder with the built web page. Leave it out to serve only the API. */
  webRoot?: string;
  logger?: boolean;
}

const SESSION_COOKIE = 'session';
/** Room for a few thousand items. */
const MAX_CSV_BYTES = 256 * 1024;

const loginBody = {
  type: 'object',
  required: ['password'],
  properties: { password: { type: 'string', maxLength: 200 } },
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
          // Generous, because the bot's own long answers come back as history.
          text: { type: 'string', maxLength: 20_000, pattern: '\\S' },
        },
      },
    },
  },
} as const;

/** Builds the app without listening on a port, so tests can call it directly. */
export function buildApp({ pool, claude, login, dailyQuestions = 100, webRoot, logger = false }: AppOptions) {
  const app = Fastify({ logger, trustProxy: true });
  app.register(fastifyCookie);

  app.setErrorHandler<Error & { statusCode?: number }>((error, request, reply) => {
    const status = error instanceof InvalidInventoryError ? 400 : (error.statusCode ?? 500);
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

  app.get('/api/session', async (request) => ({
    signedIn: !login || login.isValid(request.cookies[SESSION_COOKIE]),
  }));

  app.post<{ Body: { password: string } }>(
    '/api/login',
    { schema: { body: loginBody } },
    async (request, reply) => {
      if (!login) return reply.code(204).send();
      const result = login.signIn(request.body.password);
      if ('error' in result) {
        return result.error === 'locked'
          ? reply.code(429).send({ error: 'Too many wrong passwords. Try again in an hour' })
          : reply.code(401).send({ error: 'Wrong password' });
      }
      return reply
        .setCookie(SESSION_COOKIE, result.token, {
          path: '/',
          httpOnly: true,
          // HTTPS only when the page is on HTTPS. At home, phones open it as http://192.168.x.x.
          secure: 'auto',
          sameSite: 'strict',
          maxAge: SESSION_SECONDS,
        })
        .code(204)
        .send();
    },
  );

  // Everything registered in here needs a session.
  app.register(async (family: FastifyInstance) => {
    family.addHook('onRequest', async (request, reply) => {
      if (login && !login.isValid(request.cookies[SESSION_COOKIE])) {
        return reply.code(401).send({ error: 'Sign in first' });
      }
    });

    family.post<{ Body: { messages: ChatMessage[] } }>(
      '/api/chat',
      { schema: { body: chatBody } },
      async (request, reply) => {
        const { messages } = request.body;
        if (messages.at(-1)?.role !== 'user') {
          return reply.code(400).send({ error: 'The last message must be a question from the user' });
        }
        if (!(await countQuestion(pool, dailyQuestions))) {
          return reply.code(429).send({ error: "Today's questions are used up" });
        }
        return { reply: await chat(claude, pool, messages) };
      },
    );

    family.addContentTypeParser(
      'text/csv',
      { parseAs: 'buffer', bodyLimit: MAX_CSV_BYTES },
      (_request, body, done) => done(null, body),
    );
    family.put('/api/inventory', async (request, reply) => {
      if (!Buffer.isBuffer(request.body)) return reply.code(415).send({ error: 'Send a CSV file' });
      const items = parseInventory(request.body);
      await replaceInventory(pool, items);
      return { count: items.length };
    });
  });

  if (webRoot) app.register(fastifyStatic, { root: webRoot });
  return app;
}
