import { useEffect, useRef, useState } from 'react';
import { ApiError, askBot, type ChatMessage } from './api.ts';

const STORAGE_KEY = 'chat';

function load(): ChatMessage[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** The conversation, kept in the browser so that it survives a refresh. */
export function useChat(onSignedOut: () => void) {
  const [messages, setMessages] = useState(load);
  const [waiting, setWaiting] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const request = useRef<AbortController>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Storage is full or blocked. The chat still works, it just won't survive a refresh.
    }
  }, [messages]);

  async function ask(conversation: ChatMessage[]) {
    const controller = new AbortController();
    request.current = controller;
    setMessages(conversation);
    setWaiting(true);
    setLimitReached(false);
    try {
      const text = await askBot(conversation, controller.signal);
      if (!controller.signal.aborted) setMessages([...conversation, { role: 'assistant', text }]);
    } catch (error) {
      // The question stays without an answer, which is what `failed` reports.
      if (controller.signal.aborted || !(error instanceof ApiError)) return;
      if (error.status === 401) onSignedOut();
      setLimitReached(error.status === 429);
    } finally {
      if (!controller.signal.aborted) setWaiting(false);
    }
  }

  return {
    messages,
    waiting,
    /** True as well when the page was refreshed before the answer came. */
    failed: !waiting && messages.at(-1)?.role === 'user',
    limitReached,
    send: (text: string) => ask([...messages, { role: 'user', text }]),
    retry: () => ask(messages),
    clear: () => {
      request.current?.abort();
      setWaiting(false);
      setMessages([]);
    },
  };
}
