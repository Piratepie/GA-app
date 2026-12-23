import type { AuthUserDto } from '../fixtures/index.js';
import {
  ApiClient,
  e2eEnv,
  expect,
  getAdminConfig,
  loginApiViaCas,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 1 — F03: Bootstrap Admin & Login Restrictions', () => {
    test('T1-F03-01: BOOTSTRAP_ADMIN receives isAdmin=true without first-login race @m1', async ({
      clientAs,
    }) => {
      const regularClient = await clientAs('delegateNL', 'cas');
      const regularMe = await regularClient.get<AuthUserDto>('/api/v1/auth/me');
      expect(regularMe.status).toBe(200);
      expect(regularMe.body.isAdmin).toBe(false);

      const adminClient = await clientAs('admin', 'cas');
      const adminMe = await adminClient.get<AuthUserDto>('/api/v1/auth/me');
      expect(adminMe.status).toBe(200);
      expect(adminMe.body.id).toBe(e2eEnv.bootstrapAdmin);
      expect(adminMe.body.isAdmin).toBe(true);

      const cfgRes = await adminClient.get('/api/v1/configurations');
      expect(cfgRes.status).toBe(200);
    });

    test('T1-F03-02: Default empty allowlists permit users from any country and section via CAS @m1 @cas', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const update = await patchConfig(adminClient, {
          allowedCountries: [],
          allowedSections: [],
        });
        expect(update.status).toBe(200);

        const nlClient = await ApiClient.create();
        const deClient = await ApiClient.create();
        try {
          const nlLogin = await loginApiViaCas(nlClient, PERSONAS.delegateNL.id);
          expect(nlLogin.status).toBe(302);
          const nlMe = await nlClient.get<AuthUserDto>('/api/v1/auth/me');
          expect(nlMe.status).toBe(200);
          expect(nlMe.body.country).toBe('Netherlands');

          const deLogin = await loginApiViaCas(deClient, PERSONAS.restrictedUser.id);
          expect(deLogin.status).toBe(302);
          const deMe = await deClient.get<AuthUserDto>('/api/v1/auth/me');
          expect(deMe.status).toBe(200);
          expect(deMe.body.country).toBe('Germany');
        } finally {
          await nlClient.dispose();
          await deClient.dispose();
        }
      });
    });

    test('T1-F03-03: Setting allowedCountries permits matching delegate via CAS @m1 @cas', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const update = await patchConfig(adminClient, {
          allowedCountries: ['Netherlands'],
          allowedSections: [],
        });
        expect(update.status).toBe(200);

        const nlClient = await ApiClient.create();
        try {
          const res = await loginApiViaCas(nlClient, PERSONAS.delegateNL.id);
          expect(res.status).toBe(302);
          const me = await nlClient.get<AuthUserDto>('/api/v1/auth/me');
          expect(me.status).toBe(200);
          expect(me.body.id).toBe(PERSONAS.delegateNL.id);
        } finally {
          await nlClient.dispose();
        }
      });
    });

    test('T1-F03-04: Setting allowedSections permits matching section delegate via CAS @m1 @cas', async ({
      adminClient,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const update = await patchConfig(adminClient, {
          allowedCountries: [],
          allowedSections: [PERSONAS.delegateNL.section],
        });
        expect(update.status).toBe(200);

        const nlClient = await ApiClient.create();
        try {
          const res = await loginApiViaCas(nlClient, PERSONAS.delegateNL.id);
          expect(res.status).toBe(302);
          const me = await nlClient.get<AuthUserDto>('/api/v1/auth/me');
          expect(me.status).toBe(200);
          expect(me.body.id).toBe(PERSONAS.delegateNL.id);
        } finally {
          await nlClient.dispose();
        }
      });
    });

    test('T1-F03-05: Admin UI displays and saves allowedCountries in Configurations @m1 @ui', async ({
      adminClient,
      browser,
    }) => {
      await withConfigBackup(adminClient, async () => {
        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await loginViaCasUI(page, PERSONAS.admin.id);
          await page.goto(`${e2eEnv.baseUrl}/configurations?tab=access`);

          const countryInput = page.getByRole('textbox', {
            name: 'Allowed countries',
            exact: true,
          });
          await countryInput.fill('Netherlands');
          await page.getByRole('button', { name: 'Add to Allowed countries' }).click();
          await page.getByRole('button', { name: 'Save access & rules' }).click();

          await expect(page.getByText('Configuration saved successfully.')).toBeVisible();

          const cfg = await getAdminConfig(adminClient);
          expect(cfg.allowedCountries).toContain('Netherlands');

          await page.reload();
          await expect(
            page.getByRole('button', { name: 'Remove Netherlands from Allowed countries' }),
          ).toBeVisible();
        } finally {
          await context.close();
        }
      });
    });
  });
