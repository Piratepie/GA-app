import { createSessionCookie, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureDefaults } from '../../src/core/db/defaults.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

describe('Configurations & Email Templates Integration (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
  });

  afterAll(async () => {
    await bundle.cleanup();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
    bundle.mailTransport.clear();
  });

  it('public configuration strictly omits all user/manager/ban lists and login filters (fixes v1 Bug #18)', async () => {
    const res = await bundle.app.request('/api/v1/configurations/public');
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;

    expect(body.appTitle).toBe('Assembly app');
    expect(body.authProviders).toEqual({ cas: true, oauth: false, dev: true });

    const forbiddenKeys = [
      'administrators',
      'administratorsIds',
      'dashboardManagers',
      'dashboardManagersIds',
      'opportunitiesManagers',
      'opportunitiesManagersIds',
      'bannedUsers',
      'bannedUsersIds',
      'allowedCountries',
      'allowedSections',
      'roleMapping',
    ];
    for (const key of forbiddenKeys) {
      expect(Object.hasOwn(body, key)).toBe(false);
    }
  });

  it('names the organisation of the setup in a new app, and nobody else', async () => {
    const { prisma } = bundle.prismaHandle;
    const shown = async () => {
      const res = await bundle.app.request('/api/v1/configurations/public');
      const { legalEntityName, supportEmail } = (await res.json()) as Record<string, unknown>;
      return { legalEntityName, supportEmail };
    };

    await prisma.appConfiguration.deleteMany();
    await ensureDefaults(prisma);
    expect(await shown()).toEqual({ legalEntityName: '', supportEmail: '' });

    await prisma.appConfiguration.deleteMany();
    await ensureDefaults(prisma, { name: 'ESN Example', contactEmail: 'ga@example.org' });
    const first = { legalEntityName: 'ESN Example', supportEmail: 'ga@example.org' };
    expect(await shown()).toEqual(first);

    // A later start changes nothing
    await ensureDefaults(prisma, { name: 'Other', contactEmail: 'other@example.org' });
    expect(await shown()).toEqual(first);
  });

  it('remembers that everybody may sign in, also when a later change does not mention it', async () => {
    const { cookieHeader } = await createSessionCookie(bundle.prismaHandle.pool, 'admin');
    const request = async (body?: Record<string, unknown>) => {
      const res = await bundle.app.request('/api/v1/configurations', {
        method: body ? 'PUT' : 'GET',
        headers: {
          Cookie: cookieHeader,
          Origin: 'http://localhost:5173',
          'Content-Type': 'application/json',
        },
        ...(body && { body: JSON.stringify(body) }),
      });
      expect(res.status).toBe(200);
      return (await res.json()) as Record<string, unknown>;
    };
    const { openLoginConfirmed, ...config } = await request();
    expect(openLoginConfirmed).toBe(false);
    expect((await request({ ...config, openLoginConfirmed: true })).openLoginConfirmed).toBe(true);
    expect((await request(config)).openLoginConfirmed).toBe(true);
  });

  it('enforces >= 1 admin guard (400 AT_LEAST_ONE_ADMIN_REQUIRED) and pre-creates stub users on role assignment', async () => {
    const adminSession = await createSessionCookie(bundle.prismaHandle.pool, 'admin');
    const getRes = await bundle.app.request('/api/v1/configurations', {
      headers: { Cookie: adminSession.cookieHeader },
    });
    const current = (await getRes.json()) as Record<string, unknown>;

    // Attempting to empty administrators fails with 400 AT_LEAST_ONE_ADMIN_REQUIRED
    const emptyAdminsRes = await bundle.app.request('/api/v1/configurations', {
      method: 'PUT',
      headers: {
        Cookie: adminSession.cookieHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...current,
        administrators: [],
      }),
    });
    expect(emptyAdminsRes.status).toBe(400);
    const errJson = (await emptyAdminsRes.json()) as { error: { code: string } };
    expect(errJson.error.code).toBe('AT_LEAST_ONE_ADMIN_REQUIRED');

    // Pre-assigning a future username creates a stub user with isDashboardManager = true
    const preAssignRes = await bundle.app.request('/api/v1/configurations', {
      method: 'PUT',
      headers: {
        Cookie: adminSession.cookieHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...current,
        administrators: ['admin'],
        dashboardManagers: ['dashboard_mgr', 'future.manager'],
      }),
    });
    expect(preAssignRes.status).toBe(200);

    const stubUser = await bundle.deps.prisma.user.findUnique({ where: { id: 'future.manager' } });
    expect(stubUser).not.toBeNull();
    expect(stubUser?.isDashboardManager).toBe(true);
  });

  it('supports full MJML email template CRUD, preview, download, test-send, and reset', async () => {
    const adminSession = await createSessionCookie(bundle.prismaHandle.pool, 'admin');

    const listRes = await bundle.app.request('/api/v1/configurations/email-templates?locale=en', {
      headers: { Cookie: adminSession.cookieHeader },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { templates: Array<{ key: string }> };
    expect(listBody.templates).toHaveLength(12);

    // Invalid MJML rejected with 400
    const badRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-voting-open/en',
      {
        method: 'PUT',
        headers: {
          Cookie: adminSession.cookieHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subject: 'Broken',
          bodyMjml: '<mjml><mj-body><mj-invalid-node /></mj-body></mjml>',
        }),
      },
    );
    expect(badRes.status).toBe(400);

    // Valid MJML update persists
    const customMjml = `<mjml><mj-body><mj-section><mj-column><mj-text>Custom Voting Notice for {{user}}: {{title}}</mj-text></mj-column></mj-section></mj-body></mjml>`;
    const putRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-voting-open/en',
      {
        method: 'PUT',
        headers: {
          Cookie: adminSession.cookieHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subject: 'CUSTOM OPEN: {{title}}',
          bodyMjml: customMjml,
        }),
      },
    );
    expect(putRes.status).toBe(200);

    // Preview returns compiled HTML with custom content
    const previewRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-voting-open/en/preview',
      { headers: { Cookie: adminSession.cookieHeader } },
    );
    expect(previewRes.status).toBe(200);
    const previewBody = (await previewRes.json()) as { subject: string; html: string };
    expect(previewBody.subject).toContain('CUSTOM OPEN:');
    expect(previewBody.html).toContain('Custom Voting Notice for Ada Admin');

    // Download returns raw HTML attachment
    const dlRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-voting-open/en/preview?download=true',
      { headers: { Cookie: adminSession.cookieHeader } },
    );
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get('content-disposition')).toContain('attachment');
    expect(await dlRes.text()).toContain('Custom Voting Notice');

    // Test-send dispatches email via transport
    const testRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-voting-open/en/test',
      {
        method: 'POST',
        headers: { Cookie: adminSession.cookieHeader },
      },
    );
    expect(testRes.status).toBe(200);
    expect(bundle.mailTransport.messages).toHaveLength(1);
    expect(bundle.mailTransport.messages[0]?.to).toBe('admin@esn.org');
    expect(bundle.mailTransport.messages[0]?.subject).toContain('CUSTOM OPEN:');

    // Reset restores default subject & MJML
    const resetRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-voting-open/en/reset',
      {
        method: 'POST',
        headers: { Cookie: adminSession.cookieHeader },
      },
    );
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as { subject: string };
    expect(resetBody.subject).toBe('Voting is now open: {{title}}');
  });

  it('serializes concurrent disjoint admin PUTs without deadlocks and handles concurrent identical stub users without 409', async () => {
    // Promote delegate_nl to admin so two admins can concurrently update disjoint lists
    await bundle.deps.prisma.user.update({
      where: { id: 'delegate_nl' },
      data: { isAdmin: true },
    });

    const admin1 = await createSessionCookie(bundle.prismaHandle.pool, 'admin');
    const admin2 = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');
    const getRes = await bundle.app.request('/api/v1/configurations', {
      headers: { Cookie: admin1.cookieHeader },
    });
    const baseCfg = (await getRes.json()) as Record<string, unknown>;

    // 1. 8 rounds of concurrent disjoint administrator swaps -> zero 500 deadlocks
    for (let round = 0; round < 8; round += 1) {
      await bundle.deps.prisma.user.updateMany({
        where: { id: { in: ['admin', 'delegate_nl'] } },
        data: { isAdmin: true },
      });

      const [resA, resB] = await Promise.all([
        bundle.app.request('/api/v1/configurations', {
          method: 'PUT',
          headers: {
            Cookie: admin1.cookieHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ...baseCfg, administrators: ['admin'] }),
        }),
        bundle.app.request('/api/v1/configurations', {
          method: 'PUT',
          headers: {
            Cookie: admin2.cookieHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ...baseCfg, administrators: ['delegate_nl'] }),
        }),
      ]);

      expect([200, 403]).toContain(resA.status);
      expect([200, 403]).toContain(resB.status);
      expect(resA.status).not.toBe(500);
      expect(resB.status).not.toBe(500);

      const remainingAdmins = await bundle.deps.prisma.user.count({ where: { isAdmin: true } });
      expect(remainingAdmins).toBeGreaterThanOrEqual(1);
    }

    // 2. 8 concurrent PUTs referencing the SAME new stub user -> all 200, zero 409/500
    await bundle.deps.prisma.user.update({
      where: { id: 'admin' },
      data: { isAdmin: true },
    });

    const stubResponses = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        bundle.app.request('/api/v1/configurations', {
          method: 'PUT',
          headers: {
            Cookie: admin1.cookieHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ...baseCfg,
            administrators: ['admin'],
            dashboardManagers: ['concurrent-new-stub-same', `unique-stub-${idx}`],
          }),
        }),
      ),
    );

    expect(stubResponses.map((r) => r.status)).toEqual(Array(8).fill(200));
    const sharedStub = await bundle.deps.prisma.user.findUnique({
      where: { id: 'concurrent-new-stub-same' },
    });
    expect(sharedStub).not.toBeNull();
  });

  it('rejects whitespace/CRLF in :locale and invalid recipientEmail or malformed JSON on POST /test', async () => {
    const adminSession = await createSessionCookie(bundle.prismaHandle.pool, 'admin');

    for (const badLocale of ['en%0d%0a', 'en%0a', '%20en%20']) {
      const previewRes = await bundle.app.request(
        `/api/v1/configurations/email-templates/notify-new-question/${badLocale}/preview?download=true`,
        { headers: { Cookie: adminSession.cookieHeader } },
      );
      expect(previewRes.status).toBe(400);
    }

    // Invalid recipientEmail must return 400 VALIDATION_ERROR and send 0 emails
    const badRecipientRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-new-question/en/test',
      {
        method: 'POST',
        headers: {
          Cookie: adminSession.cookieHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ recipientEmail: 'not-a-valid-email' }),
      },
    );
    expect(badRecipientRes.status).toBe(400);
    expect(((await badRecipientRes.json()) as { error: { code: string } }).error.code).toBe(
      'VALIDATION_ERROR',
    );
    expect(bundle.mailTransport.messages).toHaveLength(0);

    // Malformed JSON must return 400 VALIDATION_ERROR and send 0 emails
    const badJsonRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-new-question/en/test',
      {
        method: 'POST',
        headers: {
          Cookie: adminSession.cookieHeader,
          'Content-Type': 'application/json',
        },
        body: '{invalid-json',
      },
    );
    expect(badJsonRes.status).toBe(400);
    expect(bundle.mailTransport.messages).toHaveLength(0);

    // Empty JSON object {} still falls back to adminUser.email
    const emptyObjRes = await bundle.app.request(
      '/api/v1/configurations/email-templates/notify-new-question/en/test',
      {
        method: 'POST',
        headers: {
          Cookie: adminSession.cookieHeader,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    );
    expect(emptyObjRes.status).toBe(200);
    expect(bundle.mailTransport.messages).toHaveLength(1);
    expect(bundle.mailTransport.messages[0]?.to).toBe('admin@esn.org');
  });

  it('handles concurrent cold-DB GET /configurations/public, GET /auth/me, and POST /auth/dev/login without 409/500 when app_configurations row id=1 is absent', async () => {
    // 1. Cold-DB concurrent GET /api/v1/configurations/public
    await bundle.prismaHandle.pool.query('DELETE FROM app_configurations WHERE id = 1');
    const publicResponses = await Promise.all(
      Array.from({ length: 10 }, () => bundle.app.request('/api/v1/configurations/public')),
    );
    expect(publicResponses.map((r) => r.status)).toEqual(Array(10).fill(200));

    // 2. Cold-DB concurrent GET /api/v1/auth/me
    const adminSession = await createSessionCookie(bundle.prismaHandle.pool, 'admin');
    await bundle.prismaHandle.pool.query('DELETE FROM app_configurations WHERE id = 1');
    const meResponses = await Promise.all(
      Array.from({ length: 10 }, () =>
        bundle.app.request('/api/v1/auth/me', {
          headers: { Cookie: adminSession.cookieHeader },
        }),
      ),
    );
    expect(meResponses.map((r) => r.status)).toEqual(Array(10).fill(200));

    // 3. Cold-DB concurrent POST /api/v1/auth/dev/login
    await bundle.prismaHandle.pool.query('DELETE FROM app_configurations WHERE id = 1');
    const devLoginResponses = await Promise.all(
      Array.from({ length: 8 }, () =>
        bundle.app.request('/api/v1/auth/dev/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: 'delegate_nl' }),
        }),
      ),
    );
    expect(devLoginResponses.map((r) => r.status)).toEqual(Array(8).fill(200));
  });
});
