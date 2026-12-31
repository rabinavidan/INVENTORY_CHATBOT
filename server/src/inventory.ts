import type pg from 'pg';
import { toSql } from 'pgvector';
import type { Item } from './csv.ts';
import { embed } from './embeddings.ts';

export interface SearchFilters {
  child?: string;
  category?: string;
  type?: string;
  size?: string;
  color?: string;
  season?: string;
  brand?: string;
  /** Loose description, e.g. "something warm for rain". It ranks results and never excludes any. */
  query?: string;
  limit?: number;
}

export interface SearchResult {
  /** All matches, which can be more than the items returned. */
  total: number;
  items: Item[];
}

/** Every value in use, so that filters can be given in the inventory's own words. */
export type Vocabulary = Record<'child' | 'category' | 'type' | 'color' | 'season' | 'brand', string[]>;

export async function getVocabulary(pool: pg.Pool): Promise<Vocabulary> {
  const { rows } = await pool.query<Vocabulary>(`
    SELECT array(SELECT DISTINCT child FROM items ORDER BY 1) AS child,
           array(SELECT DISTINCT category FROM items ORDER BY 1) AS category,
           array(SELECT DISTINCT type FROM items ORDER BY 1) AS type,
           array(SELECT DISTINCT unnest(colors) FROM items ORDER BY 1) AS color,
           array(SELECT DISTINCT season FROM items WHERE season <> 'all' ORDER BY 1) AS season,
           array(SELECT DISTINCT brand FROM items WHERE brand <> '' ORDER BY 1) AS brand`);
  return rows[0] as Vocabulary;
}

/** The text that is embedded. Fields with an exact filter mostly stay out, as they blur the meaning. */
function describe(item: Item): string {
  return [`${item.type} (${item.category})`, item.notes, item.season === 'all' ? '' : item.season]
    .filter(Boolean)
    .join(', ');
}

/** Makes the table match the CSV exactly, so rows removed from the file disappear too. */
export async function replaceInventory(pool: pg.Pool, items: Item[]) {
  const embeddings = await embed(items.map(describe));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Two uploads at once take turns. Searches are not blocked and see the old items until COMMIT.
    await client.query('LOCK TABLE items IN EXCLUSIVE MODE');
    await client.query('DELETE FROM items');
    for (const [i, item] of items.entries()) {
      await client.query('INSERT INTO items VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [
        item.id,
        item.child,
        item.category,
        item.type,
        item.size,
        item.color,
        item.season,
        item.brand,
        item.location,
        item.quantity,
        item.notes,
        toSql(embeddings[i]!),
      ]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function searchItems(pool: pg.Pool, filters: SearchFilters): Promise<SearchResult> {
  const params: unknown[] = [];
  const param = (value: unknown) => `$${params.push(value)}`;
  const exact = (value: string) => param(value.trim().toLowerCase());

  const where: string[] = [];
  if (filters.child) where.push(`lower(child) = ${exact(filters.child)}`);
  if (filters.category) where.push(`category = ${exact(filters.category)}`);
  if (filters.type) where.push(`type = ${exact(filters.type)}`);
  if (filters.size) where.push(`${exact(filters.size)} = ANY(sizes)`);
  if (filters.color) where.push(`${exact(filters.color)} = ANY(colors)`);
  if (filters.brand) where.push(`lower(brand) = ${exact(filters.brand)}`);
  // All-season items are right for a summer or winter question too.
  if (filters.season) where.push(`season IN (${exact(filters.season)}, 'all')`);

  let orderBy = 'child, category, type, id';
  if (filters.query) {
    const [vector] = await embed([filters.query]);
    orderBy = `embedding <=> ${param(toSql(vector!))}::vector, id`;
  }

  const { rows } = await pool.query(
    `SELECT id, child, category, type, sizes AS size, colors AS color, season, brand,
            location, quantity, notes, (count(*) OVER ())::int AS total
     FROM items
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY ${orderBy}
     LIMIT ${param(filters.limit ?? 20)}`,
    params,
  );
  return { total: rows[0]?.total ?? 0, items: rows.map(({ total: _, ...item }) => item as Item) };
}
