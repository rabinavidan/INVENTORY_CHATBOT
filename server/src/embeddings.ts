import { fileURLToPath } from 'node:url';
import { env, pipeline } from '@huggingface/transformers';

env.cacheDir = fileURLToPath(new URL('../.models', import.meta.url));

const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const BATCH_SIZE = 32;

// fp32, because with the smaller q8 weights an item's vector depends on what else is in its batch.
const loadExtractor = () => pipeline('feature-extraction', MODEL, { dtype: 'fp32' });
let extractor: ReturnType<typeof loadExtractor> | undefined;

export async function embed(texts: string[]): Promise<number[][]> {
  extractor ??= loadExtractor();
  const extract = await extractor;
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const output = await extract(texts.slice(i, i + BATCH_SIZE), { pooling: 'mean', normalize: true });
    vectors.push(...(output.tolist() as number[][]));
  }
  return vectors;
}
