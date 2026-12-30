import { ask } from '../ask.ts';
import { createPool } from '../db.ts';

const question = process.argv.slice(2).join(' ');
if (!question) {
  console.error('Usage: npm run search -- "blue shoes size 28"');
  process.exit(1);
}

const pool = createPool();
try {
  const { filters, total, items } = await ask(pool, question);
  const { query: _, ...exact } = filters;
  console.log('Exact filters:', Object.keys(exact).length ? exact : 'none, ranked by meaning');
  console.log(`Showing ${items.length} of ${total}`);
  console.table(
    items.map(({ id, category: _category, size, color, ...item }) => ({
      ...item,
      size: size.join('/'),
      color: color.join('/'),
    })),
  );
} finally {
  await pool.end();
}
