import { type FormEvent, useState } from 'react';
import { ApiError, uploadInventory } from './api.ts';
import type { Texts } from './texts.ts';

interface Props {
  texts: Texts;
  onSignedOut: () => void;
  onBack: () => void;
}

export function UpdateList({ texts, onSignedOut, onBack }: Props) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState<number>();
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setCount(undefined);
    setError('');
    try {
      setCount(await uploadInventory(file));
    } catch (problem) {
      const known = problem instanceof ApiError && problem.status < 500;
      if (known && problem.status === 401) return onSignedOut();
      // The server lists every bad line. Without its answer, the list may have been replaced or not.
      setError(known ? `${texts.notReplaced}\n${problem.message}` : texts.unreachable);
    }
    setBusy(false);
  }

  return (
    <>
      <header>
        <h1>{texts.update}</h1>
        <button type="button" onClick={onBack}>
          {texts.back}
        </button>
      </header>
      <main>
        <form className="page" onSubmit={submit}>
          <p>{texts.updateHelp}</p>
          <label>
            {texts.file}
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                setFile(event.target.files?.[0]);
                setCount(undefined);
                setError('');
              }}
            />
          </label>
          <button type="submit" disabled={!file || busy}>
            {busy ? texts.replacing : texts.replace}
          </button>
          {count !== undefined && <p role="status">{texts.replaced(count)}</p>}
          {error && (
            <div role="alert" className="error" dir="auto">
              {error}
            </div>
          )}
        </form>
      </main>
    </>
  );
}
