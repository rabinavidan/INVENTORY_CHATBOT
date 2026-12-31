import Anthropic from '@anthropic-ai/sdk';

export type Turn = Partial<Anthropic.Beta.BetaMessage> | { httpError: number };

export const says = (text: string): Turn => ({
  stop_reason: 'end_turn',
  content: [{ type: 'text', text, citations: null }],
});

export const searchesFor = (...searches: object[]): Turn => ({
  stop_reason: 'tool_use',
  content: searches.map((input, i) => ({
    type: 'tool_use',
    id: `toolu_${i}`,
    name: 'search_inventory',
    input,
  })) as Anthropic.Beta.BetaContentBlock[],
});

type Request = Anthropic.Beta.MessageCreateParams;

/** The real SDK, answered by `respond` instead of the network, so tests are free and repeatable. */
export function createClaudeWith(respond: (request: Request) => Turn): Anthropic {
  return new Anthropic({
    apiKey: 'fake',
    maxRetries: 0,
    fetch: async (_url, init) => {
      const turn = respond(JSON.parse(String(init?.body)));
      if ('httpError' in turn) {
        const error = { type: 'api_error', message: 'secret detail' };
        return Response.json({ type: 'error', error }, { status: turn.httpError });
      }
      return Response.json({
        id: 'msg_fake',
        type: 'message',
        role: 'assistant',
        model: 'fake',
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
        ...turn,
      });
    },
  });
}

/** Gives the scripted answers in order. `requests` holds what was sent to Claude. */
export function createFakeClaude(...turns: Turn[]) {
  const requests: Request[] = [];
  const claude = createClaudeWith((request) => {
    requests.push(request);
    const turn = turns.shift();
    if (!turn) throw new Error('The fake Claude has no more scripted answers');
    return turn;
  });
  return { claude, requests };
}
