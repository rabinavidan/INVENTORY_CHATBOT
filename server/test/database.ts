import { readFile } from 'node:fs/promises';
import { type Item, parseInventory } from '../src/csv.ts';
import { applySchema, createPool } from '../src/db.ts';
import { replaceInventory } from '../src/inventory.ts';

const SERVER = process.env.TEST_DATABASE_SERVER ?? 'postgres://inventory:inventory@127.0.0.1:5433';

export async function sampleItems(): Promise<Item[]> {
  return parseInventory(await readFile(new URL('../../data/sample-inventory.csv', import.meta.url)));
}

/** A fresh database with the sample data. Never the real one: the name always starts with "test_". */
export async function createTestDatabase(suffix: string) {
  const name = `test_${suffix}`;
  const admin = createPool(`${SERVER}/postgres`);
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();

  const pool = createPool(`${SERVER}/${name}`);
  await applySchema(pool);
  await replaceInventory(pool, await sampleItems());
  return pool;
}
