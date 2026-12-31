import { beforeAll, expect, test } from 'vitest';
import { embed } from '../../src/embeddings.ts';

// Needs no database, so the quality gate also runs it on Windows and macOS.
// The first run downloads the model, and hooks are given more time than tests.
beforeAll(() => embed(['warm up']));

test('the model runs on this system and understands both languages', async () => {
  const [question, hebrew, boots, swimsuit] = await embed([
    'something for the rain',
    'משהו לגשם',
    'rain boots',
    'swimsuit',
  ]);
  const similarity = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + value * b[i]!, 0);

  expect(question).toHaveLength(384);
  expect(similarity(question!, boots!)).toBeGreaterThan(similarity(question!, swimsuit!));
  expect(similarity(hebrew!, boots!)).toBeGreaterThan(similarity(hebrew!, swimsuit!));
});
