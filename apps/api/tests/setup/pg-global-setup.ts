import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startTestPostgres, type TestPostgresContext } from '@ga-app/test-utils';
import pg from 'pg';

const WORKER_COUNT = 4;
const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  '..',
);

let pgCtx: TestPostgresContext | null = null;

export async function setup(): Promise<() => Promise<void>> {
  let connectionString = process.env.TEST_DATABASE_URL;
  if (connectionString) {
    execFileSync('pnpm', ['--filter', '@ga-app/api', 'exec', 'prisma', 'migrate', 'deploy'], {
      cwd: REPO_ROOT,
      env: { ...process.env, DATABASE_URL: connectionString },
      stdio: 'pipe',
    });
  } else {
    pgCtx = await startTestPostgres();
    connectionString = pgCtx.connectionString;
    process.env.TEST_DATABASE_URL = connectionString;
    await pgCtx.pool.end();
  }

  const adminUrl = new URL(connectionString);
  const templateDb = adminUrl.pathname.replace(/^\//, '') || 'assembly_test';
  process.env.REHEARSAL_TEMPLATE_DB = templateDb;
  adminUrl.pathname = '/postgres';
  const adminPool = new pg.Pool({ connectionString: adminUrl.toString(), max: 1 });
  try {
    for (let i = 1; i <= WORKER_COUNT; i++) {
      await adminPool.query(`DROP DATABASE IF EXISTS assembly_test_${i} WITH (FORCE)`);
      await adminPool.query(`CREATE DATABASE assembly_test_${i} TEMPLATE "${templateDb}"`);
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
