import {
  type AdminConfiguration,
  type ApiErrorResponse,
  DEFAULT_MAJORITIES,
  type Majority,
  type UpdateConfigurationInput,
} from '@ga-app/shared';
import { createSessionCookie, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureDefaults } from '../../src/core/db/defaults.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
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

  it('public configuration strictly omits all user/manager/ban lists and login filters', async () => {
    const res = await bundle.app.request('/api/v1/configurations/public');
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;

    expect(body.appTitle).toBe('GA app');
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

  const settings = async (client: ApiClient) =>
    expectOk(client<AdminConfiguration>('GET', '/configurations'));

  it('changes only what was sent, also inside the rules and the role mapping', async () => {
    const admin = await apiAs(bundle, 'admin');
    const before = await settings(admin);
    const change = {
      openLoginConfirmed: true,
      gaRules: { maxProxies: 7 },
      roleMapping: { LOCAL_LEVEL: ['local.other'] },
    };
    await expectOk(admin('PATCH', '/configurations', change));
    await expectOk(admin('PATCH', '/configurations', { appTitle: 'GA 2027' }));

    expect(await settings(admin)).toEqual({
      ...before,
      appTitle: 'GA 2027',
      openLoginConfirmed: true,
      gaRules: { ...before.gaRules, ...change.gaRules },
      roleMapping: { ...before.roleMapping, ...change.roleMapping },
      updatedAt: expect.any(String),
    });
  });

  it('keeps a majority as long as one of the assembly rules needs it', async () => {
    const admin = await apiAs(bundle, 'admin');
    const threeQuarters: Majority = {
      id: 'three-quarters',
      name: 'Three quarters',
      needed: { numerator: 3, denominator: 4 },
      isInclusive: true,
      countedOver: 'ALL_VOTES',
    };
    const save = (change: UpdateConfigurationInput) =>
      admin<ApiErrorResponse>('PATCH', '/configurations', change);
    const refused = { status: 400, body: { error: { code: 'MAJORITY_IN_USE' } } };

    expect(await save({ gaRules: { statutesMajority: threeQuarters.id } })).toMatchObject(refused);
    // Added and used at the same time.
    const majorities = [...DEFAULT_MAJORITIES, threeQuarters];
    const add = { from: DEFAULT_MAJORITIES, to: majorities };
    const remove = { from: majorities, to: DEFAULT_MAJORITIES };
    await expectOk(save({ majorities: add, gaRules: { statutesMajority: threeQuarters.id } }));
    expect(await settings(admin)).toMatchObject({
      majorities,
      gaRules: { statutesMajority: threeQuarters.id },
    });
    expect(await save({ majorities: remove })).toMatchObject(refused);
    // Somebody who still sees the old list does not undo the new one.
    expect(await save({ majorities: add })).toMatchObject({
      status: 409,
      body: { error: { code: 'MAJORITIES_CHANGED' } },
    });
    await expectOk(save({ majorities: remove, gaRules: { statutesMajority: 'TWO_THIRDS' } }));
  });

  it('does not undo a ban or a new administrator when two people save at the same time', async () => {
    const admin = await apiAs(bundle, 'admin');
    const before = await settings(admin);
    const changes = [
      { bannedUsers: { add: ['Delegate_IT'] } },
      { administrators: { add: ['delegate_nl'] } },
      { bannedUsers: { add: ['restricted_user'] }, allowedCountries: { add: ['Italy'] } },
      { allowedCountries: { add: ['Spain', 'spain'] } },
      { bannedUsers: { remove: ['banned_user'] } },
    ];
    await Promise.all(changes.map((change) => expectOk(admin('PATCH', '/configurations', change))));

    const after = await settings(admin);
    expect(after.administrators).toEqual([...before.administrators, 'delegate_nl'].sort());
    expect(after.bannedUsers).toEqual(['delegate_it', 'restricted_user']);
    expect(after.allowedCountries.toSorted()).toEqual(['Italy', 'Spain']);
  });

  it('does not open the app to everybody because two people each removed a country', async () => {
    const admin = await apiAs(bundle, 'admin');
    await expectOk(
      admin('PATCH', '/configurations', { allowedCountries: { add: ['Italy', 'Spain'] } }),
    );
    const remove = (name: string, more = {}) =>
      admin<ApiErrorResponse>('PATCH', '/configurations', {
        allowedCountries: { remove: [name] },
        ...more,
      });
    await expectOk(remove('ITALY'));
    expect((await remove('Spain')).body.error.code).toBe('OPEN_LOGIN_NOT_CONFIRMED');
    expect((await settings(admin)).allowedCountries).toEqual(['Spain']);
    await expectOk(remove('Spain', { openLoginConfirmed: true }));
    expect((await settings(admin)).allowedCountries).toEqual([]);
    // Nothing opens here, so there is nothing to confirm
    await expectOk(admin('PATCH', '/configurations', { appTitle: 'GA 2027' }));
  });

  it('refuses the whole list that older versions sent, instead of ignoring it', async () => {
    const admin = await apiAs(bundle, 'admin');
    const before = await settings(admin);
    for (const old of [{ bannedUsers: [] }, before]) {
      expect((await admin('PATCH', '/configurations', old)).status).toBe(400);
    }
    expect(await settings(admin)).toEqual(before);
  });

  it('checks the default language against the languages that are already on', async () => {
    const admin = await apiAs(bundle, 'admin');
    const refused = await admin<ApiErrorResponse>('PATCH', '/configurations', {
      defaultLanguage: 'nl',
    });
    expect(refused.body.error.code).toBe('DEFAULT_LANGUAGE_NOT_ENABLED');
    const both = { enabledLanguages: ['en', 'nl'], defaultLanguage: 'nl' };
    await expectOk(admin('PATCH', '/configurations', both));
    expect((await admin('PATCH', '/configurations', { enabledLanguages: ['en'] })).status).toBe(
      400,
    );
  });

  it('keeps at least one administrator, and accepts people who never signed in', async () => {
    const admin = await apiAs(bundle, 'admin');
    const refused = await admin<ApiErrorResponse>('PATCH', '/configurations', {
      appTitle: 'Not saved either',
      administrators: { remove: ['admin'] },
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error.code).toBe('AT_LEAST_ONE_ADMIN_REQUIRED');
    expect((await settings(admin)).appTitle).toBe('GA app');

    await expectOk(
      admin('PATCH', '/configurations', { dashboardManagers: { add: ['future.manager'] } }),
    );
    const stub = await bundle.deps.prisma.user.findUnique({ where: { id: 'future.manager' } });
    expect(stub?.isDashboardManager).toBe(true);
  });

  it('supports full MJML email template CRUD, preview, download, test-send, and reset', async () => {
    const adminSession = await createSessionCookie(bundle.prismaHandle.pool, 'admin');

    const listRes = await bundle.app.request('/api/v1/configurations/email-templates?locale=en', {
      headers: { Cookie: adminSession.cookieHeader },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { templates: Array<{ key: string }> };
    expect(listBody.templates).toHaveLength(13);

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

  it('keeps an administrator when two of them remove each other, and never gets stuck', async () => {
    const { prisma } = bundle.deps;
    const [first, second] = [await apiAs(bundle, 'admin'), await apiAs(bundle, 'delegate_nl')];
    for (let round = 0; round < 8; round += 1) {
      await prisma.user.updateMany({
        where: { id: { in: ['admin', 'delegate_nl'] } },
        data: { isAdmin: true },
      });
      const results = await Promise.all([
        first('PATCH', '/configurations', { administrators: { remove: ['delegate_nl'] } }),
        second('PATCH', '/configurations', { administrators: { remove: ['admin'] } }),
      ]);
      for (const { status } of results) expect([200, 400, 403]).toContain(status);
      expect(await prisma.user.count({ where: { isAdmin: true } })).toBeGreaterThanOrEqual(1);
    }

    await prisma.user.update({ where: { id: 'admin' }, data: { isAdmin: true } });
    await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        expectOk(
          first('PATCH', '/configurations', {
            dashboardManagers: { add: ['same_new_person', `new_person_${index}`] },
          }),
        ),
      ),
    );
    expect((await settings(first)).dashboardManagers).toHaveLength(1 + 1 + 8);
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
