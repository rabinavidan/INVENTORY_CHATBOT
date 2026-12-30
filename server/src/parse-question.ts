import type { SearchFilters } from './inventory.ts';

export type Vocabulary = Record<'child' | 'category' | 'type' | 'color' | 'season' | 'brand', string[]>;

/**
 * Stand-in for Claude until milestone 2: turns words that exist in the
 * inventory ("blue", "shoes") and "size 28" into exact filters.
 */
export function parseQuestion(question: string, vocabulary: Vocabulary): SearchFilters {
  const filters: SearchFilters = { query: question };
  const size = question.match(/\bsize\s+(\S+)/i)?.[1];
  if (size) filters.size = size.replace(/[?.,!]+$/, '');

  const words = ` ${question
    .toLowerCase()
    .replace(/[?.,!]/g, ' ')
    .replace(/\s+/g, ' ')} `;
  for (const [field, values] of Object.entries(vocabulary) as [keyof Vocabulary, string[]][]) {
    const match = values.find((value) => words.includes(` ${value.toLowerCase()} `));
    if (match) filters[field] = match;
  }
  return filters;
}
