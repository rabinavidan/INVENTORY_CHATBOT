import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { App } from '../src/App.tsx';

/** Answers by path. A path without an answer fails like a lost connection. */
function stubApi(answers: Record<string, () => Response>) {
  const bodies: Record<string, unknown> = {};
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    bodies[path] = init.body;
    const answer = answers[path];
    if (!answer) throw new TypeError('Failed to fetch');
    return answer();
  });
  return bodies;
}
const signedIn = (value: boolean) => () => Response.json({ signedIn: value });
const status = (code: number, error?: string) => () =>
  code === 204 ? new Response(null, { status: 204 }) : Response.json({ error }, { status: code });

async function signIn() {
  await userEvent.type(await screen.findByLabelText('Family password'), 'our password{Enter}');
}

test('the password opens the chat', async () => {
  const bodies = stubApi({ '/api/session': signedIn(false), '/api/login': status(204) });
  render(<App />);
  await signIn();
  expect(await screen.findByRole('log')).toBeInTheDocument();
  expect(bodies['/api/login']).toBe('{"password":"our password"}');
});

test.each([
  [401, 'Wrong password'],
  [429, 'in an hour'],
  [500, "can't reach"],
])('explains why signing in failed with %i', async (code, message) => {
  stubApi({ '/api/session': signedIn(false), '/api/login': status(code) });
  render(<App />);
  await signIn();
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
});

test('can try again when the server cannot be reached', async () => {
  stubApi({});
  render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent("can't reach");
  stubApi({ '/api/session': signedIn(true) });
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('log')).toBeInTheDocument();
});

test('an ended session asks for the password and keeps the question', async () => {
  stubApi({ '/api/session': signedIn(true), '/api/chat': status(401), '/api/login': status(204) });
  render(<App />);
  await userEvent.type(await screen.findByRole('textbox'), 'A coat?{Enter}');
  await signIn();
  expect(await screen.findByText('A coat?')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
});

async function uploadFile() {
  render(<App />);
  await userEvent.click(await screen.findByRole('button', { name: 'Update list' }));
  const replace = screen.getByRole('button', { name: 'Replace the list' });
  expect(replace).toBeDisabled();
  await userEvent.upload(screen.getByLabelText('CSV file'), new File(['id'], 'inventory.csv'));
  await userEvent.click(replace);
}

test('uploads a new list', async () => {
  const bodies = stubApi({
    '/api/session': signedIn(true),
    '/api/inventory': () => Response.json({ count: 7 }),
  });
  await uploadFile();
  expect(await screen.findByRole('status')).toHaveTextContent('7 items');
  expect(bodies['/api/inventory']).toBeInstanceOf(File);
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('log')).toBeInTheDocument();
});

test('shows every problem in the file', async () => {
  const problems = 'Line 2, size: is empty\nLine 5, color: is empty';
  stubApi({ '/api/session': signedIn(true), '/api/inventory': status(400, problems) });
  await uploadFile();
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Nothing was changed');
  expect(alert).toHaveTextContent('Line 5');
});

test('does not claim that nothing changed when the answer never came', async () => {
  stubApi({ '/api/session': signedIn(true) });
  await uploadFile();
  expect(await screen.findByRole('alert')).not.toHaveTextContent('Nothing was changed');
});

test('an ended session during an upload asks for the password', async () => {
  stubApi({ '/api/session': signedIn(true), '/api/inventory': status(401) });
  await uploadFile();
  expect(await screen.findByLabelText('Family password')).toBeVisible();
});

test('an answer that arrives while the update page is open is kept', async () => {
  let answer: (response: Response) => void = () => {};
  stubApi({ '/api/session': signedIn(true) });
  const other = fetch;
  vi.stubGlobal('fetch', (path: string, init: RequestInit) =>
    path === '/api/chat' ? new Promise((resolve) => (answer = resolve)) : other(path, init),
  );
  render(<App />);
  await userEvent.type(await screen.findByRole('textbox'), 'A coat?{Enter}');
  await userEvent.click(screen.getByRole('button', { name: 'Update list' }));
  answer(Response.json({ reply: 'In the hall closet.' }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByText('In the hall closet.')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
