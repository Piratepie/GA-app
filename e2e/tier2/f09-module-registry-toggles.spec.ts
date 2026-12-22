import {
  assertCanonicalError,
  expect,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F09: Module Registry & Feature Toggles Security', () => {
    test('T2-F09-01: Direct API calls to /api/v1/voting-sessions return 404 MODULE_DISABLED when hideVoting=true @m2 @security', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideVoting: true })).status).toBe(200);
        const delClient = await clientAs('delegateNL');

        for (const client of [delClient, adminClient]) {
          const res = await client.get('/api/v1/voting-sessions');
          expect(res.status).toBe(404);
          expect(assertCanonicalError(res).error.code).toBe('MODULE_DISABLED');
        }
      });
    });

    test('T2-F09-02: Direct API calls to /api/v1/topics return 404 MODULE_DISABLED when hideQATopics=true @m4 @security', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideQATopics: true })).status).toBe(200);
        const delClient = await clientAs('delegateNL');

        const res = await delClient.get('/api/v1/topics');
        expect(res.status).toBe(404);
        expect(assertCanonicalError(res).error.code).toBe('MODULE_DISABLED');
      });
    });

    test('T2-F09-03: Direct API calls to /api/v1/opportunities return 404 MODULE_DISABLED when hideOpportunities=true @m4 @security', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideOpportunities: true })).status).toBe(200);
        const delClient = await clientAs('delegateNL');

        const res = await delClient.get('/api/v1/opportunities');
        expect(res.status).toBe(404);
        expect(assertCanonicalError(res).error.code).toBe('MODULE_DISABLED');
      });
    });

    test('T2-F09-04: Direct API calls to /api/v1/badges return 404 MODULE_DISABLED when hideBadges=true @m5 @security', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideBadges: true })).status).toBe(200);
        const delClient = await clientAs('delegateNL');

        const res = await delClient.get('/api/v1/badges');
        expect(res.status).toBe(404);
        expect(assertCanonicalError(res).error.code).toBe('MODULE_DISABLED');
      });
    });

    test('T2-F09-05: Core modules remain 200 OK even when ALL 4 optional module toggles are hidden @m1', async ({
      adminClient,
      anonClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect(
          (
            await patchConfig(adminClient, {
              hideQATopics: true,
              hideOpportunities: true,
              hideVoting: true,
              hideBadges: true,
            })
          ).status,
        ).toBe(200);

        expect((await anonClient.get('/health')).status).toBe(200);
        expect((await adminClient.get('/api/v1/auth/me')).status).toBe(200);
        expect((await adminClient.get('/api/v1/configurations')).status).toBe(200);
        expect((await adminClient.get('/api/v1/categories')).status).toBe(200);
        expect((await adminClient.get('/api/v1/events')).status).toBe(200);
      });
    });
  });
