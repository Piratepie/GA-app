import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    pool: 'forks',
    maxWorkers: 4,
    fileParallelism: true,
    testTimeout: 120_000,
    hookTimeout: 120_000,
    globalSetup: ['./tests/setup/pg-global-setup.ts'],
    setupFiles: ['./tests/setup/pg-worker-setup.ts'],
    include: ['tests/integration/**/*.test.ts', 'tests/invariants/permission-matrix.test.ts'],
  },
});
