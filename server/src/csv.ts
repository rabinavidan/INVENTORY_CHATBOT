import { CsvError, parse } from 'csv-parse/sync';
import { z } from 'zod';

const text = z.string().trim();
const required = text.min(1, 'is empty');
const lower = required.toLowerCase();
/** "Blue/White" -> ["blue", "white"] */
const list = lower
  .transform((value) =>
    value
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean),
  )
  .refine((parts) => parts.length > 0, 'is empty');

const itemSchema = z.object({
  id: required,
  child: required,
  category: lower.pipe(z.enum(['clothes', 'shoes', 'accessories'])),
  type: lower,
  size: list,
  color: list,
  season: lower.pipe(z.enum(['summer', 'winter', 'all'])),
  brand: text,
  location: text,
  quantity: text.regex(/^\d{1,6}$/, 'must be a whole number').transform(Number),
  notes: text,
});

/** The file has a problem that the person who made it can fix. The message says which. */
export class InvalidInventoryError extends Error {}

export type Item = z.infer<typeof itemSchema>;

const COLUMNS = Object.keys(itemSchema.shape);

/** Parses the whole file, reporting every bad row at once rather than only the first. */
export function parseInventory(file: Uint8Array): Item[] {
  let content: string;
  try {
    content = new TextDecoder('utf-8', { fatal: true }).decode(file);
  } catch {
    throw new InvalidInventoryError(
      'The file is not UTF-8. In Excel, save it as "CSV UTF-8 (Comma delimited)".',
    );
  }

  let header: string[] = [];
  let rows: { record: Record<string, string>; info: { lines: number } }[];
  try {
    rows = parse(content, {
      columns: (names: string[]) => (header = names.map((name) => name.trim().toLowerCase())),
      skip_empty_lines: true,
      skip_records_with_empty_values: true,
      info: true,
    }) as unknown as typeof rows;
  } catch (error) {
    // For example a row with too few columns, or a quote that is never closed.
    if (error instanceof CsvError) throw new InvalidInventoryError(error.message);
    throw error;
  }

  const missing = COLUMNS.filter((column) => !header.includes(column));
  if (missing.length) throw new InvalidInventoryError(`Missing columns: ${missing.join(', ')}`);
  if (!rows.length) throw new InvalidInventoryError('The file has no items.');

  const items: Item[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const { record, info } of rows) {
    const result = itemSchema.safeParse(record);
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push(`Line ${info.lines}, ${issue.path.join('.')}: ${issue.message}`);
      }
      continue;
    }
    if (seen.has(result.data.id)) errors.push(`Line ${info.lines}, id: "${result.data.id}" is used twice`);
    seen.add(result.data.id);
    items.push(result.data);
  }
  if (errors.length) throw new InvalidInventoryError(errors.join('\n'));
  return items;
}
