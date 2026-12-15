import { startTestPostgres, type TestPostgresContext } from '@ga-app/test-utils';

let pgCtx: TestPostgresContext | null = null;

export async function setup(): Promise<() => Promise<void>> {
  pgCtx = await startTestPostgres();
  process.env.TEST_DATABASE_URL = pgCtx.connectionString;

  return async () => {
    if (pgCtx) {
      await pgCtx.stop();
      pgCtx = null;
    }
  };
}
