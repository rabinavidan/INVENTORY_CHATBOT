import { useCallback, useEffect, useState } from 'react';
import { isSignedIn } from './api.ts';
import { Chat } from './Chat.tsx';
import { Login } from './Login.tsx';
import { textsFor } from './texts.ts';
import { UpdateList } from './UpdateList.tsx';
import { useChat } from './useChat.ts';

type View = 'opening' | 'unreachable' | 'login' | 'chat' | 'update';

/** Keeps the page exactly as tall as the part that the phone's keyboard leaves visible. */
function followKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const resize = () => {
    // Zooming in also shrinks the viewport, and multiplying by the scale undoes that.
    const height = viewport.height * viewport.scale;
    document.documentElement.style.setProperty('--visible-height', `${height}px`);
    // iPhones scroll the page to show the input, which is not needed once the page fits.
    if (viewport.scale === 1) window.scrollTo(0, 0);
  };
  resize();
  viewport.addEventListener('resize', resize);
  return () => viewport.removeEventListener('resize', resize);
}

export function App() {
  const { lang, dir, texts } = textsFor(navigator.language);
  const [view, setView] = useState<View>('opening');
  // Kept here rather than in Chat, so that an answer is not lost while another view is open.
  const chat = useChat(() => setView('login'));

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = texts.title;
  }, [lang, dir, texts]);

  useEffect(followKeyboard, []);

  const open = useCallback(async () => {
    setView('opening');
    try {
      setView((await isSignedIn()) ? 'chat' : 'login');
    } catch {
      setView('unreachable');
    }
  }, []);
  useEffect(() => {
    open();
  }, [open]);

  if (view === 'chat') {
    return <Chat texts={texts} chat={chat} onUpdate={() => setView('update')} />;
  }
  if (view === 'update') {
    return <UpdateList texts={texts} onSignedOut={() => setView('login')} onBack={() => setView('chat')} />;
  }
  return (
    <>
      <header>
        <h1>{texts.title}</h1>
      </header>
      <main>
        {view === 'opening' && <p role="status">{texts.thinking}</p>}
        {view === 'unreachable' && (
          <div role="alert">
            {texts.unreachable}{' '}
            <button type="button" onClick={open}>
              {texts.retry}
            </button>
          </div>
        )}
        {view === 'login' && <Login texts={texts} onSignedIn={() => setView('chat')} />}
      </main>
    </>
  );
}
