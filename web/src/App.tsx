import { type FormEvent, useEffect, useRef, useState } from 'react';
import { textsFor } from './texts.ts';
import { useChat } from './useChat.ts';

export function App() {
  const { lang, dir, texts } = textsFor(navigator.language);
  const { messages, waiting, failed, send, retry, clear } = useChat();
  const [draft, setDraft] = useState('');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = texts.title;
  }, [lang, dir, texts]);

  // Scroll down whenever the conversation changes
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages, waiting]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || waiting) return;
    send(draft.trim());
    setDraft('');
  }

  return (
    <>
      <header>
        <h1>{texts.title}</h1>
        {messages.length > 0 && (
          <button type="button" onClick={clear}>
            {texts.newChat}
          </button>
        )}
      </header>

      <main>
        {messages.length === 0 && (
          <div className="welcome">
            <p>{texts.welcome}</p>
            {texts.examples.map((example) => (
              <button key={example} type="button" onClick={() => send(example)}>
                {example}
              </button>
            ))}
          </div>
        )}
        <div role="log">
          {messages.map(({ role, text }, index) => (
            // Messages are only ever added at the end, so the index is a stable key.
            <p key={index} className={`message ${role}`} dir="auto">
              {text}
            </p>
          ))}
        </div>
        {waiting && (
          <p role="status" className="message assistant">
            {texts.thinking}
          </p>
        )}
        {failed && (
          <div role="alert" className="failed">
            {texts.failed}{' '}
            <button type="button" onClick={retry}>
              {texts.retry}
            </button>
          </div>
        )}
        <div ref={end} />
      </main>

      <form onSubmit={submit}>
        <input
          aria-label={texts.question}
          placeholder={texts.question}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={1000}
          enterKeyHint="send"
          autoComplete="off"
          // The text decides its own direction, and an empty box follows the page.
          dir={draft ? 'auto' : undefined}
        />
        <button type="submit" disabled={!draft.trim() || waiting}>
          {texts.send}
        </button>
      </form>
    </>
  );
}
