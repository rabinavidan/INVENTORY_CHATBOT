import { expect, test } from 'vitest';
import { parseInventory } from '../../src/csv.ts';

const HEADER = 'id,child,category,type,size,color,season,brand,location,quantity,notes';
const parse = (...lines: string[]) => parseInventory(Buffer.from([HEADER, ...lines].join('\n')));

test('normalizes values and splits multiple sizes and colors', () => {
  const [item] = parse('1, Noa ,Clothes,T-Shirt,104/110,Blue / White,Summer,Next,closet,2,');
  expect(item).toMatchObject({
    child: 'Noa',
    category: 'clothes',
    type: 't-shirt',
    size: ['104', '110'],
    color: ['blue', 'white'],
    season: 'summer',
    quantity: 2,
    notes: '',
  });
});

test('accepts the byte order mark Excel adds, and Hebrew text', () => {
  const items = parseInventory(Buffer.from(`\uFEFF${HEADER}\n1,נועה,clothes,מעיל,110,כחול,winter,,ארון,1,`));
  expect(items[0]).toMatchObject({ id: '1', child: 'נועה', type: 'מעיל' });
});

test('reports every bad row with its line number', () => {
  const run = () =>
    parse(
      '1,Noa,clothes,coat,110,blue,winter,,,1,',
      '1,Noa,clothes,coat,110,blue,winter,,,1,',
      '2,Noa,toys,coat,110,blue,winter,,,many,',
    );
  expect(run).toThrow(/Line 3, id: "1" is used twice/);
  expect(run).toThrow(/Line 4, category/);
  expect(run).toThrow(/Line 4, quantity: must be a whole number/);
});

test('rejects missing columns, empty files and files that are not UTF-8', () => {
  expect(() => parseInventory(Buffer.from('id,child\n1,Noa'))).toThrow(/Missing columns: category/);
  expect(() => parse()).toThrow(/no items/);
  expect(() => parseInventory(Buffer.from([0xf0, 0xe5, 0xf2]))).toThrow(/UTF-8/);
});
