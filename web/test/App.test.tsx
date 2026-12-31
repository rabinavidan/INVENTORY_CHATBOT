import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { App } from '../src/App.tsx';

const boots = {
  id: '9',
  child: 'Noa',
  type: 'boots',
  size: ['29'],
  color: ['red'],
  brand: 'Hunter',
  location: 'balcony cabinet',
  quantity: 2,
  notes: '',
};

function stubApi(respond: () => Promise<Response>) {
  const fetch = vi.fn<typeof globalThis.fetch>(respond);
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

async function searchFor(question: string) {
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByLabelText('What are you looking for?'), question);
  await user.click(screen.getByRole('button', { name: 'Search' }));
}

test('sends the question and shows what was found', async () => {
  const fetch = stubApi(async () => Response.json({ total: 7, items: [boots] }));
  await searchFor('red boots');

  expect(await screen.findByRole('heading', { name: 'red boots' })).toBeVisible();
  expect(screen.getByText('Noa, size 29, Hunter (2)')).toBeVisible();
  expect(screen.getByText('Where: balcony cabinet')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 7');
  expect(fetch.mock.calls[0]?.[1]?.body).toBe('{"question":"red boots"}');
});

test('says so when nothing matches', async () => {
  stubApi(async () => Response.json({ total: 0, items: [] }));
  await searchFor('size 99');
  expect(await screen.findByText('Nothing matches.')).toBeVisible();
});

test('shows an error when the server fails', async () => {
  stubApi(async () => new Response(null, { status: 500 }));
  await searchFor('coat');
  expect(await screen.findByRole('alert')).toHaveTextContent('Try again');
});

test('cannot search with an empty question or while a search is running', async () => {
  stubApi(() => new Promise(() => {}));
  render(<App />);
  expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();

  const user = userEvent.setup();
  await user.type(screen.getByLabelText('What are you looking for?'), 'coat{Enter}');
  expect(screen.getByRole('status')).toHaveTextContent('Searching');
  expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();
});
