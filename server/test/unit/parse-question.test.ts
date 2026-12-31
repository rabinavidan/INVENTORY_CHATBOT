import { expect, test } from 'vitest';
import { parseQuestion } from '../../src/cli/parse-question.ts';

const vocabulary = {
  child: ['Noa', 'Adam'],
  category: ['clothes', 'shoes'],
  type: ['coat', 'ballet flats'],
  color: ['blue', 'red'],
  season: ['winter', 'summer'],
  brand: ['Zara'],
};

test('turns known words into exact filters', () => {
  expect(parseQuestion('Blue shoes for noa, size 28?', vocabulary)).toEqual({
    query: 'Blue shoes for noa, size 28?',
    child: 'Noa',
    category: 'shoes',
    color: 'blue',
    size: '28',
  });
});

test('does not match parts of words', () => {
  expect(parseQuestion('something bored', vocabulary)).toEqual({ query: 'something bored' });
});
