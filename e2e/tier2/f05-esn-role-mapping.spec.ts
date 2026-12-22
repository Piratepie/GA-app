import type { AuthUserDto } from '../fixtures/index.js';
import {
  assertCanonicalError,
  expect,
  getAdminConfig,
  patchConfig,
  test,
  toUpdateConfigurationPayload,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F05: ESN Accounts Role Mapping Negative & Boundary', () => {
    test('T2-F05-01: Invalid or incomplete roleMapping keys in PUT /api/v1/configurations are rejected with 400 @m1', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async (current) => {
        const payload = {
          ...toUpdateConfigurationPayload(current),
          roleMapping: {
            SUPER_GOD_ROLE: ['*'],
          },
        };
        const res = await adminClient.put('/api/v1/configurations', payload);
        expect(res.status).toBe(400);
        assertCanonicalError(res);

        const after = await getAdminConfig(adminClient);
        expect(Object.keys(after.roleMapping)).toHaveLength(10);
      });
    });

    test('T2-F05-02: Partial substring patterns without trailing wildcard do not over-match ESN roles @m1 @cas', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        // delegate_nl has ['local.regularboardmember']
        const update = await patchConfig(adminClient, {
          roleMapping: {
            ...orig.roleMapping,
            NATIONAL_BOARD: ['local.regular'], // prefix without '*' must NOT match
            INTERNATIONAL_AC: ['al.regularboardmember'], // suffix substring must NOT match
          },
        });
        expect(update.status).toBe(200);

        const delClient = await clientAs('delegateNL', 'cas');
        const me = await delClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(me.status).toBe(200);
        expect(me.body.appRoles).not.toContain('NATIONAL_BOARD');
        expect(me.body.appRoles).not.toContain('INTERNATIONAL_AC');
        expect(me.body.appRoles).toContain('LOCAL_BOARD');
      });
    });

    test('T2-F05-03: User whose roles match zero mapping patterns resolves safely to appRoles=[] @m1 @cas', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        // banned_user has ['local.member']; override LOCAL_LEVEL so nothing matches local.member
        const update = await patchConfig(adminClient, {
          roleMapping: {
            ...orig.roleMapping,
            LOCAL_LEVEL: ['local.specificonly'],
          },
        });
        expect(update.status).toBe(200);

        const client = await clientAs('bannedUser', 'cas');
        const me = await client.get<AuthUserDto>('/api/v1/auth/me');
        expect(me.status).toBe(200);
        expect(me.body.appRoles).toEqual([]);
      });
    });

    test('T2-F05-04: Empty string pattern or non-array value in roleMapping is rejected with 400 @m1', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async (current) => {
        const emptyPattern = await adminClient.put('/api/v1/configurations', {
          ...toUpdateConfigurationPayload(current),
          roleMapping: {
            ...current.roleMapping,
            LOCAL_BOARD: [''],
          },
        });
        expect(emptyPattern.status).toBe(400);
        assertCanonicalError(emptyPattern);

        const nonArray = await adminClient.put('/api/v1/configurations', {
          ...toUpdateConfigurationPayload(current),
          roleMapping: {
            ...current.roleMapping,
            LOCAL_BOARD: 'local.regularboardmember',
          },
        });
        expect(nonArray.status).toBe(400);
        assertCanonicalError(nonArray);
      });
    });

    test('T2-F05-05: Non-admin attempting to edit roleMapping receives 403 FORBIDDEN @m1 @security', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (current) => {
        const delClient = await clientAs('delegateNL');

        const res = await delClient.put(
          '/api/v1/configurations',
          toUpdateConfigurationPayload(current),
        );
        expect(res.status).toBe(403);
        expect(assertCanonicalError(res).error.code).toBe('FORBIDDEN');
      });
    });
  });
