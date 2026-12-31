import type pg from 'pg';
import { getVocabulary, type SearchFilters, type SearchResult, searchItems } from './inventory.ts';
import { parseQuestion } from './parse-question.ts';

export interface Answer extends SearchResult {
  filters: SearchFilters;
}

/** Finds items for a question typed in plain words. Used by the search page until the chat page replaces it in milestone 3. */
export async function ask(pool: pg.Pool, question: string, limit = 5): Promise<Answer> {
  const filters = parseQuestion(question, await getVocabulary(pool));
  return { filters, ...(await searchItems(pool, { ...filters, limit })) };
}
