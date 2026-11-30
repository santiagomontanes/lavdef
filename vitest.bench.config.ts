import { defineConfig } from 'vitest/config';

/** Mediciones pesadas contra un MySQL aparte. Ver tests/bench/. */
export default defineConfig({
  test: {
    include: ['tests/bench/**/*.bench.ts'],
    setupFiles: ['tests/setup.ts'],
    fileParallelism: false,
    testTimeout: 3_600_000,
    hookTimeout: 3_600_000
  }
});
