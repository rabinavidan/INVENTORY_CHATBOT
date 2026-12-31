import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { App } from '../src/App.tsx';
import type { ChatMessage } from '../src/api.ts';

/** Answers each request with the next function. */
function stubApi(...answers: (() => Response | Promise<Response>)[]) {
  const sent: ChatMessage[][] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)).messages);
    const answer = answers.shift();
    if (!answer) throw new Error('Unexpected request');
    return answer();
  });
  return sent;
}
const reply = (text: string) => () => Response.json({ reply: text });
const failure = () => new Response(null, { status: 502 });
const never = () => new Promise<Response>(() => {});

const box = () => screen.getByRole('textbox', { name: 'Your question' });
const ask = (text: string) => userEvent.type(box(), `${text}{Enter}`);
const button = (name: string) => screen.getByRole('button', { name });

test('shows the question and the answer, and sends follow-ups with the conversation', async () => {
  const sent = stubApi(reply('Yes, in the hall closet.'), reply('Yes, size 134.'));
  render(<App />);
  await ask('A coat for Noa?');
  expect(await screen.findByText('Yes, in the hall closet.')).toBeVisible();
  expect(screen.getByText('A coat for Noa?')).toBeVisible();
  expect(box()).toHaveValue('');

  await ask('And Adam?');
  expect(await screen.findByText('Yes, size 134.')).toBeVisible();
  expect(sent[1]).toEqual([
    { role: 'user', text: 'A coat for Noa?' },
    { role: 'assistant', text: 'Yes, in the hall closet.' },
    { role: 'user', text: 'And Adam?' },
  ]);
});

test('an example question can be tapped', async () => {
  const sent = stubApi(reply('Rain boots.'));
  render(<App />);
  await userEvent.click(button('What do we have for rain?'));
  expect(await screen.findByText('Rain boots.')).toBeVisible();
  expect(sent[0]).toEqual([{ role: 'user', text: 'What do we have for rain?' }]);
  expect(screen.queryByRole('button', { name: 'Where are the winter coats?' })).not.toBeInTheDocument();
});

test('shows that it is looking, and does not send a second question meanwhile', async () => {
  const sent = stubApi(never);
  render(<App />);
  expect(button('Send')).toBeDisabled();
  await ask('A coat?');
  expect(screen.getByRole('status')).toHaveTextContent('Looking');
  await ask('Shoes?');
  expect(box()).toHaveValue('Shoes?');
  expect(sent).toHaveLength(1);
});

test('a failed question can be tried again without typing it twice', async () => {
  const sent = stubApi(failure, reply('Here it is.'));
  render(<App />);
  await ask('A coat?');
  expect(await screen.findByRole('alert')).toHaveTextContent("couldn't answer");
  await userEvent.click(button('Try again'));
  expect(await screen.findByText('Here it is.')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getAllByText('A coat?')).toHaveLength(1);
  expect(sent[1]).toEqual(sent[0]);
});

test('the conversation survives a refresh, also without its last answer', async () => {
  stubApi(reply('In the drawer.'), never);
  const page = render(<App />);
  await ask('The jeans?');
  await screen.findByText('In the drawer.');
  await ask('And the shorts?');
  page.unmount();

  render(<App />);
  expect(screen.getByText('In the drawer.')).toBeVisible();
  expect(button('Try again')).toBeVisible();
});

test('a new chat forgets everything, including an answer still on its way', async () => {
  let answer: (response: Response) => void = () => {};
  stubApi(() => new Promise((resolve) => (answer = resolve)));
  render(<App />);
  await ask('A coat?');
  await userEvent.click(button('New chat'));
  answer(Response.json({ reply: 'Too late' }));
  await new Promise((resolve) => setTimeout(resolve, 20));

  expect(screen.queryByText('Too late')).not.toBeInTheDocument();
  expect(button('What do we have for rain?')).toBeVisible();
  expect(localStorage.getItem('chat')).toBe('[]');
});

test('only recent messages are sent', async () => {
  const old = Array.from({ length: 50 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `${i}` }));
  localStorage.setItem('chat', JSON.stringify(old));
  const sent = stubApi(reply('Ok'));
  render(<App />);
  await ask('last');
  await screen.findByText('Ok');
  expect(sent[0]).toHaveLength(20);
  expect(sent[0]?.at(-1)).toEqual({ role: 'user', text: 'last' });
});

test('damaged saved data starts an empty chat', () => {
  localStorage.setItem('chat', '{broken');
  render(<App />);
  expect(button('What do we have for rain?')).toBeVisible();
});

test('the page is in Hebrew and right to left on a Hebrew phone', () => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('he-IL');
  render(<App />);
  expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  expect(document.documentElement).toHaveAttribute('lang', 'he');
  expect(button('שליחה')).toBeVisible();
});
