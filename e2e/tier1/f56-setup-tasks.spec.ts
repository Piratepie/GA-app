import {
  assertWcagAA,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe('Tier 1 — F56: What is left to set up', () => {
  test('T1-F56-01: The dashboard reminds administrators of what is missing, and nobody else @m6 @ui', async ({
    clientAs,
    browser,
  }) => {
    const client = await clientAs('admin');
    const adminContext = await browser.newContext();
    const memberContext = await browser.newContext();
    try {
      await withConfigBackup(client, async () => {
        const res = await patchConfig(client, {
          legalEntityName: 'ESN Example',
          supportEmail: '',
          allowedCountries: [],
          allowedSections: [],
          openLoginConfirmed: false,
        });
        expect(res.status).toBe(200);

        const admin = await adminContext.newPage();
        await loginViaCasUI(admin, PERSONAS.admin.id);
        await admin.goto(`${e2eEnv.baseUrl}/dashboard`);
        const tasks = admin.getByRole('region', { name: 'Finish setting up the app' });
        const contact = tasks.getByRole('heading', { name: 'Fill in a contact address' });
        const signIn = tasks.getByRole('heading', { name: 'Choose who may sign in' });
        await expect(contact).toBeVisible();
        await expect(tasks.getByRole('heading', { name: 'name of your organisation' })).toHaveCount(
          0,
        );
        await assertWcagAA(admin, 'dashboard with setup tasks');

        await tasks.getByRole('button', { name: 'Everybody may sign in' }).click();
        await expect(signIn).toHaveCount(0);

        await tasks.getByRole('link', { name: 'Fill in' }).click();
        await admin.getByLabel('Contact address').fill('assembly@example.org');
        await admin.getByRole('button', { name: /^Save/ }).click();
        await expect(admin.getByText('Configuration saved successfully.')).toBeVisible();
        await admin.goto(`${e2eEnv.baseUrl}/dashboard`);
        await expect(admin.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
        await expect(contact).toHaveCount(0);

        await patchConfig(client, { supportEmail: '' });
        const member = await memberContext.newPage();
        await loginViaCasUI(member, PERSONAS.delegateNL.id);
        await member.goto(`${e2eEnv.baseUrl}/dashboard`);
        await expect(member.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
        await member.waitForLoadState('networkidle');
        await expect(member.getByRole('region', { name: 'Finish setting up the app' })).toHaveCount(
          0,
        );
      });
    } finally {
      await adminContext.close();
      await memberContext.close();
    }
  });
});
