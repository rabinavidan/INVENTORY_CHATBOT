import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Item } from '../../src/csv.ts';
import { replaceInventory, type SearchFilters, searchItems } from '../../src/inventory.ts';
import { createTestDatabase, sampleItems } from '../database.ts';

let pool: pg.Pool;
let sample: Item[];
const ids = async (filters: SearchFilters) => (await searchItems(pool, filters)).items.map((item) => item.id);

beforeAll(async () => {
  pool = await createTestDatabase('inventory');
  sample = await sampleItems();
});
afterAll(() => pool?.end());

test('exact filters return only exact matches', async () => {
  expect(await ids({ category: 'shoes', color: 'Blue', size: '28' })).toEqual(['10']);
  expect(await ids({ child: 'noa', type: 'coat' })).toEqual(['1']);
  expect((await ids({ brand: 'nike' })).sort()).toEqual(['13', '18']);
  expect(await ids({ size: '99' })).toEqual([]);
});

test('an item with several sizes or colors matches each of them', async () => {
  expect(await ids({ size: '104' })).toEqual(['3']);
  expect(await ids({ color: 'orange' })).toEqual(['17']);
});

test('a season filter includes all-season items', async () => {
  expect((await ids({ child: 'Adam', category: 'shoes', season: 'winter' })).sort()).toEqual(['18', '20']);
});

test('a loose description ranks by meaning', async () => {
  expect((await ids({ query: 'waterproof footwear for puddles' }))[0]).toBe('9');
  expect((await ids({ query: 'something to wear at the swimming pool' }))[0]).toBe('17');
});

test('a description in another language finds English items', async () => {
  expect((await ids({ query: 'בגד ים לבריכה' }))[0]).toBe('17');
});

test('total counts matches beyond the limit', async () => {
  const result = await searchItems(pool, { child: 'Adam', limit: 2 });
  expect(result.items).toHaveLength(2);
  expect(result.total).toBe(10);
});

test('importing again drops removed rows, and a failed import changes nothing', async () => {
  try {
    await replaceInventory(pool, sample.slice(0, 3));
    expect((await searchItems(pool, {})).total).toBe(3);
    await expect(replaceInventory(pool, [...sample.slice(0, 1), ...sample.slice(0, 1)])).rejects.toThrow();
    expect((await searchItems(pool, {})).total).toBe(3);
  } finally {
    await replaceInventory(pool, sample);
  }
});
