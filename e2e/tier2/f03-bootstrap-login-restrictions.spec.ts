import {
  ApiClient,
  e2eEnv,
  expect,
  loginApiViaCas,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F03: Bootstrap Admin & Login Restrictions Negative & Security', () => {
    test('T2-F03-01: User outside allowedCountries is rejected with 403 LOGIN_RESTRICTED and UI Access Restricted alert @m1 @cas @security @ui', async ({
      adminClient,
      browser,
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

        const apiClient = await ApiClient.create();
        try {
          const res = await loginApiViaCas(apiClient, PERSONAS.restrictedUser.id, {
            acceptJson: true,
          });
          expect(res.status).toBe(403);
          const body = res.body as { error?: { code?: string; message?: string } };
          expect(body.error?.code).toBe('LOGIN_RESTRICTED');
          expect(res.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);
          expect((await apiClient.get('/api/v1/auth/me')).status).toBe(401);
        } finally {
          await apiClient.dispose();
        }

        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await loginViaCasUI(page, PERSONAS.restrictedUser.id, { expectRestricted: true });
          await expect(page.getByRole('alert')).toContainText(/Access Restricted/i);
          const cookies = await context.cookies();
          expect(cookies.find((c) => c.name === 'ga_session')).toBeUndefined();
        } finally {
          await context.close();
        }
      });
    });

    test('T2-F03-02: User outside allowedSections is rejected on CAS callback with LOGIN_RESTRICTED @m1 @cas @security', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect(
          (
            await patchConfig(adminClient, {
              allowedCountries: [],
              allowedSections: [PERSONAS.delegateNL.section],
            })
          ).status,
        ).toBe(200);

        const client = await ApiClient.create();
        try {
          const res = await loginApiViaCas(client, PERSONAS.delegateIT.id, { acceptJson: true });
          expect(res.status).toBe(403);
          const body = res.body as { error?: { code?: string } };
          expect(body.error?.code).toBe('LOGIN_RESTRICTED');
          expect((await client.get('/api/v1/auth/me')).status).toBe(401);
        } finally {
          await client.dispose();
        }
      });
    });

    test('T2-F03-03: Case-insensitive and whitespace-trimmed matching works on allowedCountries and allowedSections @m1 @cas', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect(
          (
            await patchConfig(adminClient, {
              allowedCountries: ['  nEtHeRlAnDs  '],
              allowedSections: [`  ${PERSONAS.delegateNL.section.toLowerCase()}  `],
            })
          ).status,
        ).toBe(200);

        const client = await ApiClient.create();
        try {
          const res = await loginApiViaCas(client, PERSONAS.delegateNL.id);
          expect(res.status).toBe(302);
          expect((await client.get('/api/v1/auth/me')).status).toBe(200);
        } finally {
          await client.dispose();
        }
      });
    });

    test('T2-F03-04: Admin / BOOTSTRAP_ADMIN is never locked out even when country is outside allowedCountries @m1 @cas @security', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        // Admin is Belgium; restrict to Netherlands only
        expect(
          (
            await patchConfig(adminClient, {
              allowedCountries: ['Netherlands'],
              allowedSections: [],
            })
          ).status,
        ).toBe(200);

        const freshAdmin = await ApiClient.create();
        try {
          const res = await loginApiViaCas(freshAdmin, PERSONAS.admin.id);
          expect(res.status).toBe(302);
          const me = await freshAdmin.get<{ id: string; isAdmin: boolean }>('/api/v1/auth/me');
          expect(me.status).toBe(200);
          expect(me.body.id).toBe(e2eEnv.bootstrapAdmin);
          expect(me.body.isAdmin).toBe(true);
        } finally {
          await freshAdmin.dispose();
        }
      });
    });

    test('T2-F03-05: Combined allowedCountries AND allowedSections rejects user matching country but wrong section @m1 @cas @security', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        // delegate_nl is Netherlands / ESN Leiden; allow Netherlands + ESN Amsterdam only
        expect(
          (
            await patchConfig(adminClient, {
              allowedCountries: ['Netherlands'],
              allowedSections: ['ESN Amsterdam'],
            })
          ).status,
        ).toBe(200);

        const nlClient = await ApiClient.create();
        try {
          const res = await loginApiViaCas(nlClient, PERSONAS.delegateNL.id, { acceptJson: true });
          expect(res.status).toBe(403);
          const body = res.body as { error?: { code?: string } };
          expect(body.error?.code).toBe('LOGIN_RESTRICTED');
          expect(res.setCookieHeaders.some((h) => h.startsWith('ga_session='))).toBe(false);
        } finally {
          await nlClient.dispose();
        }
      });
    });
  });
