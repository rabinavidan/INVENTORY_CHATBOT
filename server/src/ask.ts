import type pg from 'pg';
import { type SearchFilters, type SearchResult, searchItems } from './inventory.ts';
import { parseQuestion, type Vocabulary } from './parse-question.ts';

export interface Answer extends SearchResult {
  filters: SearchFilters;
}

/** Finds items for a question typed in plain words. Milestone 2 puts Claude in charge of this step. */
export async function ask(pool: pg.Pool, question: string, limit = 5): Promise<Answer> {
  const { rows } = await pool.query<Vocabulary>(`
    SELECT array(SELECT DISTINCT child FROM items) AS child,
           array(SELECT DISTINCT category FROM items) AS category,
           array(SELECT DISTINCT type FROM items) AS type,
           array(SELECT DISTINCT unnest(colors) FROM items) AS color,
           array(SELECT DISTINCT season FROM items WHERE season <> 'all') AS season,
           array(SELECT DISTINCT brand FROM items WHERE brand <> '') AS brand`);
  const filters = parseQuestion(question, rows[0] as Vocabulary);
  return { filters, ...(await searchItems(pool, { ...filters, limit })) };
}
