import {
  assertCanonicalError,
  expect,
  getAdminConfig,
  PERSONAS,
  patchConfig,
  test,
  toUpdateConfigurationPayload,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F07: Admin Config & Roles Negative & Security', () => {
    test('T2-F07-01: Permission matrix — unauthenticated and non-admin roles cannot PUT /api/v1/configurations @m1 @security @invariant', async ({
      adminClient,
      anonClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (current) => {
        const attempt = {
          ...toUpdateConfigurationPayload(current),
          administrators: [...current.administrators, PERSONAS.delegateNL.id],
        };

        const anonRes = await anonClient.put('/api/v1/configurations', attempt);
        expect(anonRes.status).toBe(401);
        assertCanonicalError(anonRes);

        for (const role of ['dashboardMgr', 'oppMgr', 'delegateNL', 'bannedUser'] as const) {
          const client = await clientAs(role);
          const res = await client.put('/api/v1/configurations', attempt);
          expect(res.status).toBe(403);
          expect(assertCanonicalError(res).error.code).toBe('FORBIDDEN');
        }

        const after = await getAdminConfig(adminClient);
        expect(after.administrators).toEqual(current.administrators);
      });
    });

    test('T2-F07-02: At least one admin invariant rejects administrators=[] with 400 AT_LEAST_ONE_ADMIN_REQUIRED @m1 @security @invariant', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async (before) => {
        const res = await patchConfig(adminClient, { administrators: [] });
        expect(res.status).toBe(400);
        const err = assertCanonicalError(res);
        expect(['AT_LEAST_ONE_ADMIN_REQUIRED', 'VALIDATION_ERROR']).toContain(err.error.code);

        const after = await getAdminConfig(adminClient);
        expect(after.administrators).toEqual(before.administrators);
      });
    });

    test('T2-F07-03: Empty appTitle, invalid timezone, invalid usersOriginDisplay, and malformed supportEmail return 400 @m1', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async (current) => {
        const base = toUpdateConfigurationPayload(current);

        const badTitle = await adminClient.put('/api/v1/configurations', {
          ...base,
          appTitle: '   ',
        });
        expect(badTitle.status).toBe(400);
        assertCanonicalError(badTitle);

        const badTz = await adminClient.put('/api/v1/configurations', {
          ...base,
          timezone: 'Mars/Olympus',
        });
        expect(badTz.status).toBe(400);
        assertCanonicalError(badTz);

        const badOrigin = await adminClient.put('/api/v1/configurations', {
          ...base,
          usersOriginDisplay: 'planet',
        });
        expect(badOrigin.status).toBe(400);
        assertCanonicalError(badOrigin);

        const badEmail = await adminClient.put('/api/v1/configurations', {
          ...base,
          supportEmail: 'not-an-email',
        });
        expect(badEmail.status).toBe(400);
        assertCanonicalError(badEmail);
      });
    });

    test('T2-F07-04: Mixed-case and duplicate usernames in role arrays are normalized and deduplicated @m1', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const res = await patchConfig(adminClient, {
          administrators: ['ADMIN', 'admin', ' admin '],
          bannedUsers: ['Banned_User', 'banned_user', ' BANNED_USER '],
        });
        expect(res.status).toBe(200);
        expect(res.body.administrators).toEqual(['admin']);
        expect(res.body.bannedUsers).toEqual(['banned_user']);
      });
    });

    test('T2-F07-05: Unsafe javascript: privacyPolicyUrl is rejected with 400 @m1 @security', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const res = await patchConfig(adminClient, {
          privacyPolicyUrl: 'javascript:alert(1)',
        });
        expect(res.status).toBe(400);
        assertCanonicalError(res);
      });
    });

    test('T2-F07-06: defaultLanguage not included in enabledLanguages is rejected with 400 @m1', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const res = await patchConfig(adminClient, {
          enabledLanguages: ['en'],
          defaultLanguage: 'nl',
        });
        expect(res.status).toBe(400);
        assertCanonicalError(res);
      });
    });
  });
