export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

/** The server only looks at recent messages, so older ones are not sent. */
const MAX_SENT = 20;
const TIMEOUT_MS = 90_000;

/** Sends the conversation and returns the answer to its last message. */
export async function askBot(messages: ChatMessage[], signal: AbortSignal): Promise<string> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: messages.slice(-MAX_SENT) }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  });
  if (!response.ok) throw new Error(`Chat failed with status ${response.status}`);
  const { reply } = (await response.json()) as { reply: string };
  return reply;
}
