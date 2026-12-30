import { readFile } from 'node:fs/promises';
import { parseInventory } from '../csv.ts';
import { applySchema, createPool } from '../db.ts';
import { replaceInventory } from '../inventory.ts';

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run import -- <file.csv>');
  process.exit(1);
}

const pool = createPool();
try {
  const items = parseInventory(await readFile(file));
  await applySchema(pool);
  await replaceInventory(pool, items);
  console.log(`Imported ${items.length} items from ${file}`);
} catch (error) {
  console.error(`Import failed, nothing was changed.\n${error instanceof Error ? error.message || error : error}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
