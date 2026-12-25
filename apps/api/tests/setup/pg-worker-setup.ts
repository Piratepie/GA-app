const poolId = process.env.VITEST_POOL_ID ?? '1';
if (process.env.TEST_DATABASE_URL) {
  const url = new URL(process.env.TEST_DATABASE_URL);
  url.pathname = `/assembly_test_${poolId}`;
  process.env.TEST_DATABASE_URL = url.toString();
}
