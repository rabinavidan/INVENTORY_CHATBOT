import { expect, test } from 'vitest';
import { FamilyLogin, SESSION_SECONDS } from '../../src/auth.ts';

const PASSWORD = 'correct horse';
const HOUR = 60 * 60 * 1000;

function tokenFrom(login: FamilyLogin, now?: number) {
  const result = login.signIn(PASSWORD, now);
  if ('error' in result) throw new Error(result.error);
  return result.token;
}

test('a session is valid until it expires', () => {
  const login = new FamilyLogin(PASSWORD);
  const token = tokenFrom(login, 0);
  expect(login.isValid(token, SESSION_SECONDS * 1000 - 1)).toBe(true);
  expect(login.isValid(token, SESSION_SECONDS * 1000)).toBe(false);
});

test('made-up and changed sessions are refused', () => {
  const login = new FamilyLogin(PASSWORD);
  const [expires, signature] = tokenFrom(login).split('.');
  const later = Number(expires) + 1;
  for (const token of [undefined, '', '.', 'x', `${expires}.`, `${later}.${signature}`, `${expires}.x`]) {
    expect(login.isValid(token)).toBe(false);
  }
});

test('changing the password signs everyone out, and restarting does not', () => {
  const token = tokenFrom(new FamilyLogin(PASSWORD));
  expect(new FamilyLogin(PASSWORD).isValid(token)).toBe(true);
  expect(new FamilyLogin('another password').isValid(token)).toBe(false);
});

test('after 20 wrong passwords, nobody can sign in for an hour', () => {
  const login = new FamilyLogin(PASSWORD);
  const token = tokenFrom(login, 0);
  for (let i = 0; i < 20; i++) expect(login.signIn('wrong', 0)).toEqual({ error: 'wrong' });
  expect(login.signIn(PASSWORD, HOUR - 1)).toEqual({ error: 'locked' });
  expect(login.isValid(token, HOUR - 1)).toBe(true);
  expect(login.signIn(PASSWORD, HOUR)).toHaveProperty('token');
});

test('a short password is refused', () => {
  expect(() => new FamilyLogin('short')).toThrow('at least 10');
});
