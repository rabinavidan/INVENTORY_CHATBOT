import type pg from 'pg';
import { searchItems } from '../../src/inventory.ts';
import { createTestDatabase } from '../database.ts';
import { QUESTIONS } from './questions.ts';

// How often does search find the right item for a loose question, compared with keyword search?
// No filters and no Claude, so this measures only the ranking.

/** Postgres full text search over the same words that are embedded. Any matching word counts. */
async function byKeywords(pool: pg.Pool, question: string): Promise<string[]> {
  const { rows } = await pool.query<{ id: string }>(
    `WITH q AS (
       SELECT replace(plainto_tsquery('english', $1)::text, '&', '|')::tsquery AS query
     ), docs AS (
       SELECT id, to_tsvector('english', concat_ws(' ', type, category, notes, season)) AS words FROM items
     )
     SELECT id FROM docs, q WHERE words @@ query ORDER BY ts_rank(words, query) DESC, id`,
    [question],
  );
  return rows.map(({ id }) => id);
}

const byMeaning = async (pool: pg.Pool, question: string) =>
  (await searchItems(pool, { query: question })).items.map(({ id }) => id);

const pool = await createTestDatabase('eval');
const results = [];
for (const { question, expected } of QUESTIONS) {
  // 1 = the best result is right. Infinity = no right item was found at all.
  const rank = (ids: string[]) => {
    const index = ids.findIndex((id) => expected.includes(id));
    return index < 0 ? Number.POSITIVE_INFINITY : index + 1;
  };
  results.push({
    question,
    language: /[א-ת]/.test(question) ? 'Hebrew' : 'English',
    keywords: rank(await byKeywords(pool, question)),
    meaning: rank(await byMeaning(pool, question)),
  });
}
await pool.end();
console.table(results);

for (const language of ['English', 'Hebrew']) {
  const group = results.filter((result) => result.language === language);
  for (const method of ['keywords', 'meaning'] as const) {
    const within = (n: number) => `${group.filter((result) => result[method] <= n).length}/${group.length}`;
    const mrr = group.reduce((sum, result) => sum + 1 / result[method], 0) / group.length;
    console.log(`${language}, by ${method}: first ${within(1)}, top 3 ${within(3)}, MRR ${mrr.toFixed(2)}`);
  }
}
