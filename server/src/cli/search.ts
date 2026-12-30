import { createPool } from '../db.ts';
import { searchItems } from '../inventory.ts';
import { parseQuestion, type Vocabulary } from './parse-question.ts';

const question = process.argv.slice(2).join(' ');
if (!question) {
  console.error('Usage: npm run search -- "blue shoes size 28"');
  process.exit(1);
}

const pool = createPool();
try {
  const { rows } = await pool.query<Vocabulary>(`
    SELECT array(SELECT DISTINCT child FROM items) AS child,
           array(SELECT DISTINCT category FROM items) AS category,
           array(SELECT DISTINCT type FROM items) AS type,
           array(SELECT DISTINCT unnest(colors) FROM items) AS color,
           array(SELECT DISTINCT season FROM items WHERE season <> 'all') AS season,
           array(SELECT DISTINCT brand FROM items WHERE brand <> '') AS brand`);
  const filters = parseQuestion(question, rows[0]!);
  const { total, items } = await searchItems(pool, { ...filters, limit: 5 });

  const { query: _, ...exact } = filters;
  console.log('Exact filters:', Object.keys(exact).length ? exact : 'none, ranked by meaning');
  console.log(`Showing ${items.length} of ${total}`);
  console.table(
    items.map(({ id, category: _category, size, color, ...item }) => ({
      ...item, size: size.join('/'), color: color.join('/'),
    })),
  );
} finally {
  await pool.end();
}
