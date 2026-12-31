import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      include: ['src/**/*.ts'],
      // Thin entry points: the e2e tests start main.ts, and the CLIs only print.
      exclude: ['src/main.ts', 'src/cli/**'],
      thresholds: { statements: 90, branches: 80, functions: 90, lines: 90 },
    },
    projects: [
      { test: { name: 'unit', include: ['test/unit/**/*.test.ts'] } },
      {
        test: {
          name: 'integration',
          include: ['test/integration/**/*.test.ts'],
          // The first run downloads the embedding model.
          hookTimeout: 180_000,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
