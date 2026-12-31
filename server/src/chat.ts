import type Anthropic from '@anthropic-ai/sdk';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import type pg from 'pg';
import { z } from 'zod';
import { getVocabulary, searchItems, type Vocabulary } from './inventory.ts';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

/** Claude answered, but not with something we can show, such as a refusal or a cut-off reply. */
export class UnusableReplyError extends Error {}

const MODEL = 'claude-opus-5-6';
/** Enough for follow-up questions, while a long chat doesn't keep getting more expensive. */
const MAX_HISTORY = 20;

const systemPrompt = (vocabulary: Vocabulary) => `\
You help a parent find their kids' clothes and shoes at home. You answer from the family's inventory, \
which you can only see through the search_inventory tool.

- Search before you answer anything about what they own, also for follow-up questions. Never name an \
item, size or place that is not in the search results.
- If nothing fits, say so. If something close exists, such as the next size up, offer it as an alternative \
and say how it differs.
- Say where the item is kept, because that is usually the next question.
- Answer in the language of the question, also when the inventory is in another language. Keep it short and \
friendly, in plain text without Markdown, since it is read on a phone. For several items, put each on its own line.
- If a question has nothing to do with the kids' clothes or shoes, say briefly what you can help with.

Values used in the inventory:
${JSON.stringify(vocabulary)}`;

const createSearchTool = (pool: pg.Pool) =>
  betaZodTool({
    name: 'search_inventory',
    description: `Searches the inventory of kids' clothes and shoes. Every filter must match exactly, so use the \
inventory's own values and leave out filters you are not sure about. An item for all seasons matches any season. \
"query" is a loose description in any language, compared by meaning. It only sorts the results, best first, and never \
removes any, so judge for yourself which ones really fit. "total" counts all matches, and at most 20 are returned.`,
    inputSchema: z.object({
      child: z.string().optional(),
      category: z.string().optional(),
      type: z.string().optional(),
      size: z.string().optional().describe('One size, such as "110" or "28"'),
      color: z.string().optional().describe('One color'),
      season: z.string().optional(),
      brand: z.string().optional(),
      query: z.string().optional().describe('For example "something warm for rain"'),
    }),
    run: async (filters) => JSON.stringify(await searchItems(pool, { ...filters, limit: 20 })),
  });

/** The recent messages, starting with a question because a conversation has to. */
function recent(messages: ChatMessage[]): ChatMessage[] {
  const latest = messages.slice(-MAX_HISTORY);
  return latest.slice(latest.findIndex((message) => message.role === 'user'));
}

/** Answers the last message. The caller keeps the conversation, so the server stores nothing. */
export async function chat(claude: Anthropic, pool: pg.Pool, messages: ChatMessage[]): Promise<string> {
  const reply = await claude.beta.messages.toolRunner({
    model: MODEL,
    max_tokens: 16_000,
    max_iterations: 8,
    output_config: { effort: 'low' },
    system: systemPrompt(await getVocabulary(pool)),
    tools: [createSearchTool(pool)],
    messages: recent(messages).map(({ role, text }) => ({ role, content: text })),
    // If a safety check wrongly declines a question, another Claude model answers it.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    // Message threads can skip the fallback above.
    thread: false,
  });

  const text = reply.content
    .flatMap((block) => (block.type === 'text' ? block.text : []))
    .join('')
    .trim();
  if (reply.stop_reason !== 'end_turn' || !text) {
    throw new UnusableReplyError(`Claude stopped with "${reply.stop_reason}"`);
  }
  return text;
}
