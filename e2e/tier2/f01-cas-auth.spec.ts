import type { AuthUserDto } from '../fixtures/index.js';
import {
  ApiClient,
  assertCanonicalError,
  e2eEnv,
  expect,
  issueFakeCasTicket,
  loginApiViaCas,
  PERSONAS,
  test,
} from '../fixtures/index.js';

test.describe('Tier 2 — F01: CAS 2/3 Authentication Negative & Security', () => {
  test('T2-F01-01: Invalid / unknown CAS service ticket is rejected without setting session cookie @m1 @cas @security', async ({
    anonClient,
  }) => {
    const res = await anonClient.get('/api/v1/auth/cas/callback?ticket=ST-INVALID-999999', {
      maxRedirects: 0,
      headers: { Accept: 'application/json' },
    });
    expect(res.status).toBe(401);
    const err = assertCanonicalError(res);
    expect(err.error.code).toBe('CAS_VALIDATION_FAILED');
    expect(res.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);

    const meRes = await anonClient.get('/api/v1/auth/me');
    expect(meRes.status).toBe(401);
  });

  test('T2-F01-02: Replay of already-consumed CAS service ticket fails without issuing cookie @m1 @cas @security', async () => {
    const firstClient = await ApiClient.create();
    const replayClient = await ApiClient.create();
    try {
      const first = await loginApiViaCas(firstClient, PERSONAS.delegateNL.id);
      expect(first.status).toBe(302);
      expect(first.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(true);

      const replay = await replayClient.get(
        `/api/v1/auth/cas/callback?ticket=${encodeURIComponent(first.ticket)}`,
        {
          maxRedirects: 0,
          headers: { Accept: 'application/json' },
        },
      );
      expect(replay.status).toBe(401);
      const err = assertCanonicalError(replay);
      expect(err.error.code).toBe('CAS_VALIDATION_FAILED');
      expect(replay.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);
    } finally {
      await firstClient.dispose();
      await replayClient.dispose();
    }
  });

  test('T2-F01-03: Missing or empty ticket parameter on CAS callback returns 401 cleanly @m1 @cas @bug-fix', async ({
    anonClient,
  }) => {
    const missingRes = await anonClient.get('/api/v1/auth/cas/callback', {
      maxRedirects: 0,
      headers: { Accept: 'application/json' },
    });
    expect(missingRes.status).toBe(401);
    assertCanonicalError(missingRes);
    expect(missingRes.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);

    const emptyRes = await anonClient.get('/api/v1/auth/cas/callback?ticket=', {
      maxRedirects: 0,
      headers: { Accept: 'application/json' },
    });
    expect(emptyRes.status).toBe(401);
    assertCanonicalError(emptyRes);
    expect(emptyRes.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);
  });

  test('T2-F01-04: Open-redirect and ?localhost= injection attempts on CAS login/callback are neutralized (Bug #6) @m1 @cas @security @bug-fix', async () => {
    const client = await ApiClient.create();
    try {
      const loginRes = await client.get(
        '/api/v1/auth/cas/login?localhost=9999&returnTo=https://evil.example/steal',
        { maxRedirects: 0 },
      );
      expect(loginRes.status).toBe(302);
      const loginLoc = loginRes.headers.location ?? '';
      expect(loginLoc).not.toContain('evil.example');
      expect(loginLoc).not.toContain('localhost:9999');

      const serviceParam = new URL(loginLoc).searchParams.get('service') ?? '';
      const nonce = new URL(serviceParam).searchParams.get('nonce') ?? '';
      const ticket = await issueFakeCasTicket(PERSONAS.delegateNL.id, serviceParam);

      const cbRes = await client.get(
        `/api/v1/auth/cas/callback?nonce=${encodeURIComponent(nonce)}&ticket=${encodeURIComponent(ticket)}&localhost=9999&returnTo=//evil.example/pwn`,
        { maxRedirects: 0 },
      );
      expect(cbRes.status).toBe(302);
      const cbLoc = cbRes.headers.location ?? '';
      expect(cbLoc).not.toContain('evil.example');
      expect(cbLoc).not.toContain('localhost:9999');
      expect(cbLoc).not.toContain('token=');
      expect(new URL(cbLoc).origin).toBe(new URL(e2eEnv.baseUrl).origin);
      expect(new URL(cbLoc).pathname).toBe('/dashboard');
    } finally {
      await client.dispose();
    }
  });

  test('T2-F01-05: Browser-mode CAS callback failure redirects cleanly to /auth?error=CAS_VALIDATION_FAILED without session cookie @m1 @cas @security', async ({
    anonClient,
  }) => {
    const res = await anonClient.get('/api/v1/auth/cas/callback?ticket=ST-BAD-XML-AUTH-FAIL', {
      maxRedirects: 0,
      headers: { Accept: 'text/html' },
    });
    expect(res.status).toBe(302);
    const loc = res.headers.location ?? '';
    expect(loc).toContain('/auth?error=CAS_VALIDATION_FAILED');
    expect(res.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);
  });

  test('T2-F01-06: CAS login with empty optional picture attribute succeeds with avatarUrl=null and safe defaults @m1 @cas', async () => {
    const client = await ApiClient.create();
    try {
      const casRes = await loginApiViaCas(client, PERSONAS.delegateNL.id);
      expect(casRes.status).toBe(302);

      const meRes = await client.get<AuthUserDto>('/api/v1/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.id).toBe(PERSONAS.delegateNL.id);
      expect(meRes.body.avatarUrl).toBeNull();
      expect(meRes.body.isAdmin).toBe(false);
      expect(Array.isArray(meRes.body.roles)).toBe(true);
    } finally {
      await client.dispose();
    }
  });
});
