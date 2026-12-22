import { spawn } from 'node:child_process';
import path from 'node:path';
import {
  ApiClient,
  assertCanonicalError,
  e2eEnv,
  expect,
  loginApiViaDev,
  PERSONAS,
  test,
} from '../fixtures/index.js';

function spawnApiWithEnv(envOverrides: Record<string, string | undefined>): Promise<{
  code: number | null;
  stderr: string;
}> {
  const apiEntry = path.resolve(process.cwd(), '../apps/api/dist/index.js');
  const childEnv: Record<string, string | undefined> = {
    ...process.env,
    NODE_ENV: 'production',
    PORT: '39999',
    ...envOverrides,
  };
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === undefined) {
      delete childEnv[k];
    }
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [apiEntry], {
      env: childEnv as NodeJS.ProcessEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('API child process did not exit within 5s'));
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

test.describe('Tier 2 — F32: Packaging & Runtime Production Guardrails', () => {
  test('T2-F32-01: Production DevProvider hard-block refuses to boot with AUTH_PROVIDER=dev @m6 @security', async () => {
    const result = await spawnApiWithEnv({
      AUTH_PROVIDER: 'dev',
      DATABASE_URL: e2eEnv.databaseUrl,
      SESSION_SECRET: 'prod-check-session-secret-0123456789abcdef',
      STATS_HMAC_SECRET: 'prod-check-stats-hmac-secret-0123456789abcdef',
    });
    expect(result.code).not.toBe(0);
    expect(result.stderr).toMatch(/DevProvider|SECURITY VIOLATION/i);
  });

  test('T2-F32-02: Fail-fast Zod env validation rejects missing/weak production secrets @m6 @security', async () => {
    const weakSecret = await spawnApiWithEnv({
      AUTH_PROVIDER: 'cas',
      DATABASE_URL: e2eEnv.databaseUrl,
      SESSION_SECRET: 'too-short',
      STATS_HMAC_SECRET: 'prod-check-stats-hmac-secret-0123456789abcdef',
    });
    expect(weakSecret.code).not.toBe(0);
    expect(weakSecret.stderr).toMatch(/SESSION_SECRET|env|invalid|32/i);

    const devPlaceholder = await spawnApiWithEnv({
      AUTH_PROVIDER: 'cas',
      DATABASE_URL: e2eEnv.databaseUrl,
      SESSION_SECRET: 'dev-placeholder-secret-that-is-over-32-chars-long',
      STATS_HMAC_SECRET: 'prod-check-stats-hmac-secret-0123456789abcdef',
    });
    expect(devPlaceholder.code).not.toBe(0);
    expect(devPlaceholder.stderr).toMatch(/dev-\*|SECURITY VIOLATION/i);
  });

  test('T2-F32-03: Session cookie flags enforced and API errors leak zero stack traces @m6 @security', async ({
    anonClient,
  }) => {
    const client = await ApiClient.create();
    try {
      const login = await loginApiViaDev(client, PERSONAS.delegateNL.id);
      const setCookie = login.setCookieHeaders.find((h) => h.startsWith('ga_session='));
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');
      expect(setCookie).toContain('Path=/');
    } finally {
      await client.dispose();
    }

    const notFound = await anonClient.get('/api/v1/does-not-exist-stack-check');
    expect(notFound.status).toBe(404);
    assertCanonicalError(notFound);
    expect(notFound.rawText).not.toContain('at Object.');
    expect(notFound.rawText).not.toContain('/home/');
    expect(notFound.rawText).not.toContain('.ts:');
  });

  test('T2-F32-04: Unknown /api/v1/* routes return JSON 404 (never SPA index.html) @m6', async ({
    anonClient,
  }) => {
    const getRes = await anonClient.get('/api/v1/this-route-does-not-exist');
    expect(getRes.status).toBe(404);
    expect(getRes.headers['content-type'] ?? '').toContain('application/json');
    assertCanonicalError(getRes);
    expect(getRes.rawText).not.toContain('<html');

    const postRes = await anonClient.post('/api/v1/this-route-does-not-exist', {});
    expect(postRes.status).toBe(404);
    expect(postRes.headers['content-type'] ?? '').toContain('application/json');
    assertCanonicalError(postRes);
  });

  test('T2-F32-05: Static asset and media endpoint path traversal attempts rejected safely @m6 @security', async ({
    anonClient,
  }) => {
    for (const apiPath of [
      '/api/v1/media/images/..%2F..%2Fetc%2Fpasswd',
      '/api/v1/media/..%2F..%2Fpackage.json',
    ]) {
      const res = await anonClient.get(apiPath);
      expect([400, 401, 403, 404]).toContain(res.status);
      assertCanonicalError(res);
      expect(res.headers['content-type'] ?? '').toContain('application/json');
      expect(res.rawText).not.toContain('root:x:');
      expect(res.rawText).not.toContain('DATABASE_URL');
      expect(res.rawText).not.toContain('"devDependencies"');
      expect(res.rawText).not.toContain('SESSION_SECRET');
    }

    const envRes = await anonClient.get('/..%2F..%2F.env');
    expect(envRes.status).toBeLessThan(500);
    const isRejected = [400, 403, 404].includes(envRes.status);
    const isSpaFallback =
      envRes.status === 200 && (envRes.headers['content-type'] ?? '').includes('text/html');
    expect(isRejected || isSpaFallback).toBe(true);
    expect(envRes.rawText).not.toContain('root:x:');
    expect(envRes.rawText).not.toContain('DATABASE_URL');
    expect(envRes.rawText).not.toContain('"devDependencies"');
    expect(envRes.rawText).not.toContain('SESSION_SECRET');
  });
});
