export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

/** The server answered, but not with success. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The server only looks at recent messages, so older ones are not sent. */
const MAX_SENT = 20;
/** Long enough for an answer, and for the server to wake up. */
const TIMEOUT_MS = 90_000;

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const signals = [AbortSignal.timeout(TIMEOUT_MS), ...(init.signal ? [init.signal] : [])];
  const response = await fetch(path, { ...init, signal: AbortSignal.any(signals) });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(response.status, body.error ?? '');
  }
  return response;
}

const post = (path: string, body: unknown, signal?: AbortSignal) =>
  request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

export async function isSignedIn(): Promise<boolean> {
  const { signedIn } = (await (await request('/api/session')).json()) as { signedIn: boolean };
  return signedIn;
}

export async function signIn(password: string): Promise<void> {
  await post('/api/login', { password });
}

/** Sends the conversation and returns the answer to its last message. */
export async function askBot(messages: ChatMessage[], signal: AbortSignal): Promise<string> {
  const response = await post('/api/chat', { messages: messages.slice(-MAX_SENT) }, signal);
  const { reply } = (await response.json()) as { reply: string };
  return reply;
}

/** Replaces the whole inventory and returns how many items it has now. */
export async function uploadInventory(file: File): Promise<number> {
  const response = await request('/api/inventory', {
    method: 'PUT',
    headers: { 'content-type': 'text/csv' },
    body: file,
  });
  const { count } = (await response.json()) as { count: number };
  return count;
}
