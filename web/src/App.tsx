import { type FormEvent, useState } from 'react';
import { type SearchResult, search } from './api.ts';
import { ItemCard } from './ItemCard.tsx';

type State = { status: 'idle' | 'loading' | 'error' } | { status: 'done'; result: SearchResult };

export function App() {
  const [question, setQuestion] = useState('');
  const [state, setState] = useState<State>({ status: 'idle' });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState({ status: 'loading' });
    try {
      setState({ status: 'done', result: await search(question) });
    } catch {
      setState({ status: 'error' });
    }
  }

  return (
    <main>
      <h1>Kids' closet</h1>
      <form onSubmit={submit}>
        <label htmlFor="question">What are you looking for?</label>
        <input
          id="question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="blue shoes size 28"
          maxLength={500}
          dir="auto"
        />
        <button type="submit" disabled={!question.trim() || state.status === 'loading'}>
          Search
        </button>
      </form>

      <p role="status">
        {state.status === 'loading' && 'Searching…'}
        {state.status === 'done' &&
          (state.result.total === 0
            ? 'Nothing matches.'
            : `Showing ${state.result.items.length} of ${state.result.total}`)}
      </p>
      {state.status === 'error' && <p role="alert">Search isn't working right now. Try again.</p>}
      {state.status === 'done' && (
        <ul>
          {state.result.items.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </ul>
      )}
    </main>
  );
}
