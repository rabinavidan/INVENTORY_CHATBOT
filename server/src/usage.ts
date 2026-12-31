import type pg from 'pg';

/** Counts a question, and returns false when the day's limit is used up. Kept in the database to survive restarts. */
export async function countQuestion(pool: pg.Pool, dailyLimit: number): Promise<boolean> {
  const { rowCount } = await pool.query(
    `INSERT INTO usage (day, questions) SELECT current_date, 1 WHERE $1 > 0
     ON CONFLICT (day) DO UPDATE SET questions = usage.questions + 1 WHERE usage.questions < $1`,
    [dailyLimit],
  );
  return rowCount === 1;
}
