import { ApiClient, expect, loginApiViaCas, PERSONAS, SseClient, test } from '../fixtures/index.js';

test.describe('Tier 3 — T3-22: Session Cookie Security & Server-Side Logout Revocation Across REST & SSE', () => {
  test('T3-22: CAS login sets HttpOnly/SameSite=Lax cookie with zero URL tokens; logout revokes both REST and SSE @m1 @cas @sse @invariant @bug-fix', async ({
    anonClient,
  }) => {
    const client = await ApiClient.create();
    try {
      const casRes = await loginApiViaCas(client, PERSONAS.delegateNL.id);
      expect(casRes.status).toBe(302);
      expect(casRes.location ?? '').not.toContain('token=');
      expect(casRes.location ?? '').not.toContain('jwt=');

      const sessionHeader = casRes.setCookieHeaders.find((h) => h.startsWith('ga_session='));
      expect(sessionHeader).toBeDefined();
      expect(sessionHeader).toContain('HttpOnly');
      expect(sessionHeader).toContain('SameSite=Lax');
      expect(sessionHeader).toContain('Path=/');

      const rawSession = await client.getSessionCookieValue();
      expect(rawSession).toBeTruthy();

      // Confirm active REST + SSE access
      expect((await client.get('/api/v1/auth/me')).status).toBe(200);
      const sseBefore = await SseClient.open('/api/v1/sse/user', `ga_session=${rawSession ?? ''}`);
      try {
        expect(sseBefore.status).toBe(200);
        await sseBefore.waitForEvent((f) => f.event === 'connected', 5_000);
      } finally {
        sseBefore.close();
      }

      // Logout revokes server-side session
      const logout = await client.post('/api/v1/auth/logout');
      expect(logout.status).toBe(204);
      const clearHeader = logout.setCookieHeaders.find((h) => h.startsWith('ga_session='));
      expect(clearHeader).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);

      // Replaying old cookie returns 401 on BOTH REST and SSE
      const replayRest = await anonClient.get('/api/v1/auth/me', {
        headers: { Cookie: `ga_session=${rawSession ?? ''}` },
      });
      expect(replayRest.status).toBe(401);

      const replaySse = await SseClient.open('/api/v1/sse/user', `ga_session=${rawSession ?? ''}`);
      try {
        expect(replaySse.status).toBe(401);
      } finally {
        replaySse.close();
      }
    } finally {
      await client.dispose();
    }
  });
});
