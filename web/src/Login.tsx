import { type FormEvent, useState } from 'react';
import { ApiError, signIn } from './api.ts';
import type { Texts } from './texts.ts';

function explain(error: unknown, texts: Texts) {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 401) return texts.wrongPassword;
  if (status === 429) return texts.locked;
  return texts.unreachable;
}

export function Login({ texts, onSignedIn }: { texts: Texts; onSignedIn: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signIn(password);
      onSignedIn();
    } catch (problem) {
      setError(explain(problem, texts));
      setBusy(false);
    }
  }

  return (
    <form className="page" onSubmit={submit}>
      <label>
        {texts.password}
        <input
          type="password"
          autoComplete="current-password"
          dir="ltr"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {error && <div role="alert">{error}</div>}
      <button type="submit" disabled={!password || busy}>
        {texts.signIn}
      </button>
    </form>
  );
}
