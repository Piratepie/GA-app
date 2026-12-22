import type { AuthUserDto } from '../fixtures/index.js';
import {
  ApiClient,
  assertCanonicalError,
  expect,
  loginApiViaDev,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F04: Session Management & Live Permissions Security', () => {
    test('T2-F04-01: Forged or missing ga_session cookie returns 401 UNAUTHORIZED @m1 @security @bug-fix', async ({
      anonClient,
    }) => {
      const forged = await anonClient.get('/api/v1/auth/me', {
        headers: { Cookie: 'ga_session=forged_random_token_1234567890abcdef' },
      });
      expect(forged.status).toBe(401);
      expect(assertCanonicalError(forged).error.code).toBe('UNAUTHORIZED');

      const missing = await anonClient.get('/api/v1/auth/me');
      expect(missing.status).toBe(401);
      expect(assertCanonicalError(missing).error.code).toBe('UNAUTHORIZED');
    });

    test('T2-F04-02: Session token passed via query string or Authorization Bearer is rejected (Bug #6) @m1 @security @bug-fix', async ({
      adminClient,
      anonClient,
    }) => {
      const validToken = await adminClient.getSessionCookieValue();
      expect(validToken).toBeTruthy();

      const queryAttempt = await anonClient.get(
        `/api/v1/auth/me?token=${encodeURIComponent(validToken ?? '')}&ga_session=${encodeURIComponent(validToken ?? '')}`,
      );
      expect(queryAttempt.status).toBe(401);

      const bearerAttempt = await anonClient.get('/api/v1/auth/me', {
        headers: { Authorization: `Bearer ${validToken ?? ''}` },
      });
      expect(bearerAttempt.status).toBe(401);
    });

    test('T2-F04-03: Revoked session cannot access any protected endpoint after logout @m1 @security', async ({
      anonClient,
    }) => {
      const client = await ApiClient.create();
      try {
        const login = await loginApiViaDev(client, PERSONAS.admin.id);
        expect(login.status).toBe(200);
        const token = await client.getSessionCookieValue();
        expect(token).toBeTruthy();

        const logout = await client.post('/api/v1/auth/logout');
        expect(logout.status).toBe(204);

        const replayHeaders = { Cookie: `ga_session=${token ?? ''}` };
        expect(
          (await anonClient.get('/api/v1/configurations', { headers: replayHeaders })).status,
        ).toBe(401);
        expect(
          (await anonClient.get('/api/v1/categories', { headers: replayHeaders })).status,
        ).toBe(401);
      } finally {
        await client.dispose();
      }
    });

    test('T2-F04-04: Live permission demotion takes effect immediately without 5m cache (Bug #7) @m1 @security @bug-fix', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        const promotedClient = await clientAs('scrutineer');

        expect(
          (
            await patchConfig(adminClient, {
              administrators: [...orig.administrators, PERSONAS.scrutineer.id],
            })
          ).status,
        ).toBe(200);
        expect((await promotedClient.get('/api/v1/configurations')).status).toBe(200);

        expect(
          (
            await patchConfig(adminClient, {
              administrators: orig.administrators.filter((u) => u !== PERSONAS.scrutineer.id),
            })
          ).status,
        ).toBe(200);

        const afterCfg = await promotedClient.get('/api/v1/configurations');
        expect(afterCfg.status).toBe(403);
        assertCanonicalError(afterCfg);

        const afterMe = await promotedClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(afterMe.status).toBe(200);
        expect(afterMe.body.isAdmin).toBe(false);
      });
    });

    test('T2-F04-05: Live banning flips isBanned=true immediately on /auth/me without re-login @m1 @security @bug-fix', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async (orig) => {
        const targetClient = await clientAs('delegateIT');
        const before = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(before.body.isBanned).toBe(false);

        expect(
          (
            await patchConfig(adminClient, {
              bannedUsers: [...orig.bannedUsers, PERSONAS.delegateIT.id],
            })
          ).status,
        ).toBe(200);

        const after = await targetClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(after.status).toBe(200);
        expect(after.body.isBanned).toBe(true);
      });
    });

    test('T2-F04-06: POST /api/v1/auth/logout without session returns 401 UNAUTHORIZED cleanly @m1', async ({
      anonClient,
    }) => {
      const res = await anonClient.post('/api/v1/auth/logout');
      expect(res.status).toBe(401);
      expect(assertCanonicalError(res).error.code).toBe('UNAUTHORIZED');
    });
  });
