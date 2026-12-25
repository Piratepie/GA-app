import { startTestPostgres, type TestPostgresContext } from '@ga-app/test-utils';

const WORKER_COUNT = 4;

let pgCtx: TestPostgresContext | null = null;

export async function setup(): Promise<() => Promise<void>> {
  pgCtx = await startTestPostgres();
  process.env.TEST_DATABASE_URL = pgCtx.connectionString;

  // Disconnect the pool briefly if needed? pgCtx.pool has no open connections yet,
  // so assembly_test can be cloned as a template for each parallel Vitest worker.
  await pgCtx.pool.end();
  const adminUrl = new URL(pgCtx.connectionString);
  adminUrl.pathname = '/postgres';
  const { default: pg } = await import('pg');
  const adminPool = new pg.Pool({ connectionString: adminUrl.toString(), max: 1 });
  try {
    for (let i = 1; i <= WORKER_COUNT; i++) {
      await adminPool.query(`CREATE DATABASE assembly_test_${i} TEMPLATE assembly_test`);
    }
  } finally {
    await adminPool.end();
  }

  return async () => {
    if (pgCtx) {
      await pgCtx.container.stop();
      pgCtx = null;
    }
  };
}
