import { spawn } from 'node:child_process';
import path from 'node:path';
import {
  ApiClient,
  assertCanonicalError,
  e2eEnv,
  expect,
  issueFakeCasTicket,
  loginApiViaCas,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

function spawnProdBootCheck(extraEnv: Record<string, string>): Promise<{
  code: number | null;
  stderr: string;
}> {
  const apiEntry = path.resolve(process.cwd(), '../apps/api/dist/index.js');
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [apiEntry], {
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: '39999',
        DATABASE_URL: e2eEnv.databaseUrl,
        SESSION_SECRET: 'prod-guard-test-session-secret-0123456789abcdef',
        STATS_HMAC_SECRET: 'prod-guard-test-stats-hmac-secret-0123456789abcdef',
        ...extraEnv,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`API process did not exit within 5s in production boot guard check`));
    }, 5_000);

    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ code, stderr });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

test.describe
  .serial('Tier 2 — F02: Dev Login & Fake CAS Negative & Security', () => {
    test('T2-F02-01: Production boot guard hard-refuses AUTH_PROVIDER=dev and DEV_AUTH_ENABLED=true @m1 @security', async () => {
      const devProviderRun = await spawnProdBootCheck({
        AUTH_PROVIDER: 'dev',
        DEV_AUTH_ENABLED: 'false',
      });
      expect(devProviderRun.code).not.toBe(0);
      expect(devProviderRun.stderr).toMatch(/DevProvider|SECURITY VIOLATION/i);

      const devFlagRun = await spawnProdBootCheck({
        AUTH_PROVIDER: 'cas',
        DEV_AUTH_ENABLED: 'true',
      });
      expect(devFlagRun.code).not.toBe(0);
      expect(devFlagRun.stderr).toMatch(/DevProvider|SECURITY VIOLATION/i);
    });

    test('T2-F02-02: Dev login with unknown userId returns 404 USER_NOT_FOUND and sets no cookie @m1 @security', async ({
      anonClient,
    }) => {
      const res = await anonClient.post('/api/v1/auth/dev/login', {
        userId: 'nonexistent_ghost_user_999',
      });
      expect(res.status).toBe(404);
      const err = assertCanonicalError(res);
      expect(err.error.code).toBe('USER_NOT_FOUND');
      expect(res.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);
    });

    test('T2-F02-03: Dev login rejects malformed payloads (missing body, empty userId, __proto__) safely @m1', async ({
      anonClient,
    }) => {
      const emptyBody = await anonClient.post('/api/v1/auth/dev/login', {});
      expect(emptyBody.status).toBe(400);
      assertCanonicalError(emptyBody);

      const emptyId = await anonClient.post('/api/v1/auth/dev/login', { userId: '' });
      expect(emptyId.status).toBe(400);
      assertCanonicalError(emptyId);

      const protoId = await anonClient.post('/api/v1/auth/dev/login', { userId: '__proto__' });
      expect([400, 404]).toContain(protoId.status);
      assertCanonicalError(protoId);

      const health = await anonClient.get('/health');
      expect(health.status).toBe(200);
    });

    test('T2-F02-04: Both Dev Login and Fake CAS enforce allowedCountries restriction for disallowed user @m1 @security', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect(
          (
            await patchConfig(adminClient, {
              allowedCountries: ['Netherlands'],
              allowedSections: [],
            })
          ).status,
        ).toBe(200);

        const devClient = await ApiClient.create();
        const casClient = await ApiClient.create();
        try {
          const devAttempt = await devClient.post('/api/v1/auth/dev/login', {
            userId: PERSONAS.restrictedUser.id,
          });
          expect(devAttempt.status).toBe(403);
          expect(assertCanonicalError(devAttempt).error.code).toBe('LOGIN_RESTRICTED');

          const casAttempt = await loginApiViaCas(casClient, PERSONAS.restrictedUser.id, {
            acceptJson: true,
          });
          expect(casAttempt.status).toBe(403);
          expect(casAttempt.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);
        } finally {
          await devClient.dispose();
          await casClient.dispose();
        }
      });
    });

    test('T2-F02-05: Fake CAS rejects service URL mismatch between /login and /p3/serviceValidate @m1 @cas @security', async () => {
      const legitService = `${e2eEnv.apiUrl}/api/v1/auth/cas/callback`;
      const ticket = await issueFakeCasTicket(PERSONAS.delegateNL.id, legitService);

      const res = await fetch(
        `${e2eEnv.fakeCasUrl}/p3/serviceValidate?service=${encodeURIComponent('http://attacker.example/cb')}&ticket=${encodeURIComponent(ticket)}`,
      );
      expect(res.status).toBe(200);
      const xml = await res.text();
      expect(xml).toContain('INVALID_SERVICE');
      expect(xml).not.toContain('<cas:authenticationSuccess>');
    });
  });
