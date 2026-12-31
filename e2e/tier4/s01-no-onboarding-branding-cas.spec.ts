import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createPngBuffer,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 4 — S01: Pre-GA Instance Onboarding, Branding, Templates & Country Restriction', () => {
    test('S01: Full M1 admin onboarding, logo upload, categories/events, email template test, country restriction & mobile CAS @m1 @a11y @zero-3p @cas @mailpit', async ({
      adminClient,
      browser,
      mailpit,
    }) => {
      const runId = uniqueRunId('s01');
      const customTitle = `ESN NL GA ${runId}`;
      const catName = `Statutory ${runId}`;
      const evtName = `NP 2026 ${runId}`;

      await withConfigBackup(adminClient, async () => {
        const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const adminPage = await adminCtx.newPage();
        const adminGuard = attachZeroThirdPartyGuard(adminPage);

        const itCtx = await browser.newContext({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          isMobile: true,
        });
        const itPage = await itCtx.newPage();
        const itGuard = attachZeroThirdPartyGuard(itPage);

        const nlCtx = await browser.newContext({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          isMobile: true,
        });
        const nlPage = await nlCtx.newPage();
        const nlGuard = attachZeroThirdPartyGuard(nlPage);

        try {
          // 1. Unauthenticated / -> /auth + WCAG 2.1 AA + CAS login
          await adminPage.goto(`${e2eEnv.baseUrl}/`);
          await adminPage.waitForURL(/\/auth/);
          await assertWcagAA(adminPage, 'S01 Login');

          await loginViaCasUI(adminPage, PERSONAS.admin.id);
          await expect(adminPage.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

          // 2. Basics and appearance
          await adminPage.goto(`${e2eEnv.baseUrl}/configurations`);
          await adminPage.getByLabel('Name of the app').fill(customTitle);
          await adminPage.getByRole('button', { name: 'Save changes' }).click();
          await expect(adminPage.getByText('Settings saved.')).toBeVisible();

          await adminPage.goto(`${e2eEnv.baseUrl}/configurations?tab=general`);
          await assertWcagAA(adminPage, 'S01 Appearance');

          await adminPage.getByLabel('Logo on a white background', { exact: true }).setInputFiles({
            name: `logo-${runId}.png`,
            mimeType: 'image/png',
            buffer: createPngBuffer(800, 400),
          });
          await expect(adminPage.getByText('Logo uploaded. Save changes to apply.')).toBeVisible();

          await adminPage.getByRole('button', { name: 'Save changes' }).click();
          await expect(adminPage.getByText('Settings saved.')).toBeVisible();

          // 3. Categories & Events management + WCAG 2.1 AA
          await adminPage.goto(`${e2eEnv.baseUrl}/configurations/categories`);
          await assertWcagAA(adminPage, 'S01 Categories');
          await adminPage.getByRole('button', { name: 'New category' }).click();
          const catDialog = adminPage.getByRole('dialog');
          await catDialog.getByLabel('Category name').fill(catName);
          await catDialog.getByRole('radio', { name: 'ESN Cyan' }).click();
          await catDialog.getByRole('button', { name: 'Create' }).click();
          await expect(adminPage.getByText(catName)).toBeVisible();

          await adminPage.goto(`${e2eEnv.baseUrl}/configurations/events`);
          await assertWcagAA(adminPage, 'S01 Events');
          await adminPage.getByRole('button', { name: 'New event' }).click();
          const evtDialog = adminPage.getByRole('dialog');
          await evtDialog.getByLabel('Event name').fill(evtName);
          await evtDialog.getByRole('button', { name: 'Create' }).click();
          await expect(adminPage.getByText(evtName)).toBeVisible();

          // 4. Email Template preview + test email delivery to Mailpit
          await adminPage.goto(`${e2eEnv.baseUrl}/configurations?tab=emails`);
          await expect(adminPage.getByText('New Q&A Question')).toBeVisible();
          await adminPage.getByRole('button', { name: 'View: New Q&A Question' }).click();
          const tplDialog = adminPage.getByRole('dialog');
          await expect(tplDialog.locator('iframe[title="Email preview"]')).toBeVisible();
          await tplDialog.getByRole('button', { name: 'Close dialog' }).click();
          await expect(tplDialog).toHaveCount(0);

          const sentAt = new Date();
          await adminPage.getByRole('button', { name: 'Send test: New Q&A Question' }).click();
          await tplDialog.getByRole('button', { name: 'Send test email' }).click();
          await expect(
            adminPage.getByText(`Test email sent to ${PERSONAS.admin.email}.`),
          ).toBeVisible();

          const testMail = await mailpit.waitForEmail({
            to: PERSONAS.admin.email,
            receivedAfter: sentAt,
            timeoutMs: 10_000,
          });
          expect(testMail.HTML).toContain('<html');

          await expect(tplDialog).toHaveCount(0);

          // 5. Country login restriction: allowedCountries = ["Netherlands"]
          await adminPage.goto(`${e2eEnv.baseUrl}/configurations?tab=access`);
          await adminPage
            .getByRole('textbox', { name: 'Allowed countries', exact: true })
            .fill('Netherlands');
          await adminPage.getByRole('button', { name: 'Add to Allowed countries' }).click();
          await adminPage.getByRole('button', { name: 'Save changes' }).click();
          await expect(adminPage.getByText('Settings saved.')).toBeVisible();

          // 6. Disallowed delegateIT (Italy) on Mobile 390x844 sees Access Restricted alert
          await loginViaCasUI(itPage, PERSONAS.delegateIT.id, { expectRestricted: true });
          await expect(itPage.getByRole('alert')).toContainText(/Access Restricted/i);
          expect((await itCtx.cookies()).find((c) => c.name === 'ga_session')).toBeUndefined();
          expect(
            await itPage.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
          ).toBe(true);

          // 7. Allowed delegateNL (Netherlands) on Mobile 390x844 lands on branded Dashboard
          await loginViaCasUI(nlPage, PERSONAS.delegateNL.id);
          await expect(nlPage.getByRole('link', { name: customTitle })).toBeVisible();
          await expect(
            nlPage.getByRole('navigation', { name: 'Mobile bottom navigation' }),
          ).toBeVisible();
          expect(
            await nlPage.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
          ).toBe(true);
          await assertWcagAA(nlPage, 'S01 Dashboard Mobile');

          // Zero third-party network requests across all 3 browser contexts
          adminGuard.assertNoThirdPartyRequests();
          itGuard.assertNoThirdPartyRequests();
          nlGuard.assertNoThirdPartyRequests();
        } finally {
          adminGuard.detach();
          itGuard.detach();
          nlGuard.detach();
          await adminCtx.close();
          await itCtx.close();
          await nlCtx.close();

          // Clean up created category & event
          const cats = await adminClient.get<{ categories: Array<{ id: string; name: string }> }>(
            '/api/v1/categories?all=true',
          );
          const catRow = cats.body.categories?.find((c) => c.name === catName);
          if (catRow) await adminClient.delete(`/api/v1/categories/${catRow.id}`);

          const evts = await adminClient.get<{ events: Array<{ id: string; name: string }> }>(
            '/api/v1/events?all=true',
          );
          const evtRow = evts.body.events?.find((e) => e.name === evtName);
          if (evtRow) await adminClient.delete(`/api/v1/events/${evtRow.id}`);
        }
      });
    });
  });
