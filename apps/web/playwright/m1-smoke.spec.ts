import { expect, test } from '@playwright/test';
import { assertWcagAA, attachThirdPartyGuard, loginViaFakeCas, MAILPIT_API_URL } from './helpers';

test.describe('M1 Smoke Suite (Fake CAS + PostgreSQL 18 + Mailpit + WCAG 2.1 AA)', () => {
  test('1. CAS admin login sets HttpOnly cookie with no token in URL and loads Configurations', async ({
    page,
    context,
  }) => {
    const guard = attachThirdPartyGuard(page);

    await loginViaFakeCas(page, 'admin');
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(page.url()).not.toContain('token');
    expect(page.url()).not.toContain('ticket');

    const cookies = await context.cookies();
    const sessionCookie = cookies.find((c) => c.name === 'ga_session');
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);
    expect(sessionCookie?.sameSite).toBe('Lax');

    await page.goto('/configurations');
    await expect(page.getByRole('heading', { level: 1, name: 'Configurations' })).toBeVisible();
    for (const tabLabel of [
      'General & Branding',
      'Modules',
      'Roles & Access',
      'Email Templates',
      'Categories',
      'Events',
    ]) {
      await expect(page.getByRole('tab', { name: tabLabel })).toBeVisible();
    }

    guard.assertNoThirdPartyRequests();
  });

  test('2. Restricted-country user is blocked with LOGIN_RESTRICTED error UI and no session cookie', async ({
    page,
    browser,
  }) => {
    await loginViaFakeCas(page, 'admin');
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto('/configurations?tab=access');
    await page.getByLabel('Allowed countries', { exact: true }).fill('Netherlands');
    await page.getByRole('button', { name: 'Add to Allowed countries' }).click();
    await page.getByRole('button', { name: 'Save access & rules' }).click();
    await expect(page.getByText('Configuration saved successfully.')).toBeVisible();

    const isolatedContext = await browser.newContext();
    const isolatedPage = await isolatedContext.newPage();

    try {
      await loginViaFakeCas(isolatedPage, 'restricted_user');
      await expect(isolatedPage).toHaveURL(/\/auth\?error=LOGIN_RESTRICTED/);

      const alert = isolatedPage.getByRole('alert');
      await expect(alert).toBeVisible();
      await expect(alert).toContainText('Access Restricted');
      await expect(isolatedPage.locator('a[href^="mailto:"]').first()).toBeVisible();

      const restrictedCookies = await isolatedContext.cookies();
      expect(restrictedCookies.find((c) => c.name === 'ga_session')).toBeUndefined();
    } finally {
      await isolatedContext.close();
      await page.goto('/configurations?tab=access');
      await page.getByRole('button', { name: 'Remove Netherlands from Allowed countries' }).click();
      await page.getByRole('button', { name: 'Save access & rules' }).click();
      await expect(page.getByText('Configuration saved successfully.')).toBeVisible();
    }
  });

  test('3. Branding update & module toggle sync live across desktop and mobile navigation', async ({
    page,
  }) => {
    await loginViaFakeCas(page, 'admin');
    await expect(page).toHaveURL(/\/dashboard$/);

    try {
      // Update App Title
      await page.goto('/configurations?tab=general');
      const titleInput = page.getByLabel('Application title');
      await titleInput.fill('ESN Smoke GA');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('Configuration saved successfully.')).toBeVisible();

      await expect(page.locator('header')).toContainText('ESN Smoke GA');
      await expect(page).toHaveTitle('ESN Smoke GA');

      // Toggle Hide Voting ON
      await page.getByRole('tab', { name: 'Modules' }).click();
      await page.getByRole('switch', { name: 'Hide Voting' }).click();
      await page.getByRole('button', { name: 'Save module settings' }).click();
      await expect(page.getByText('Configuration saved successfully.')).toBeVisible();

      // Desktop nav hides Voting
      const primaryNav = page.getByRole('navigation', { name: 'Primary navigation' });
      await expect(primaryNav.getByRole('link', { name: 'Voting' })).toHaveCount(0);

      // Mobile viewport shows bottom nav with >= 44px touch targets and hides Voting
      await page.setViewportSize({ width: 390, height: 844 });
      const mobileNav = page.getByRole('navigation', { name: 'Mobile bottom navigation' });
      await expect(mobileNav).toBeVisible();
      await expect(mobileNav.getByRole('link', { name: 'Voting' })).toHaveCount(0);

      const mobileLinks = mobileNav.locator('a');
      const count = await mobileLinks.count();
      expect(count).toBeGreaterThanOrEqual(4);
      for (let i = 0; i < count; i++) {
        const box = await mobileLinks.nth(i).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    } finally {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/configurations?tab=general');
      await page.getByLabel('Application title').fill('Assembly app');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('Configuration saved successfully.')).toBeVisible();

      await page.getByRole('tab', { name: 'Modules' }).click();
      const votingSwitch = page.getByRole('switch', { name: 'Hide Voting' });
      if ((await votingSwitch.getAttribute('aria-checked')) === 'true') {
        await votingSwitch.click();
        await page.getByRole('button', { name: 'Save module settings' }).click();
        await expect(page.getByText('Configuration saved successfully.')).toBeVisible();
      }
    }
  });

  test('4. Categories and Events full CRUD, archive/unarchive, and delete', async ({ page }) => {
    await loginViaFakeCas(page, 'admin');
    await expect(page).toHaveURL(/\/dashboard$/);

    // Categories CRUD
    await page.goto('/configurations?tab=categories');
    await page.getByRole('button', { name: 'New category' }).click();
    await page.getByLabel('Category name').fill('Smoke Category');
    await page.getByRole('radio', { name: 'ESN Orange' }).click();
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText('Smoke Category')).toBeVisible();

    await page.getByRole('button', { name: 'Edit Smoke Category' }).click();
    await page.getByLabel('Category name').fill('Smoke Category Updated');
    await page.getByRole('radio', { name: 'ESN Dark Blue' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Smoke Category Updated')).toBeVisible();

    await page.getByRole('button', { name: 'Archive Smoke Category Updated' }).click();
    await expect(page.getByText('Smoke Category Updated')).toHaveCount(0);

    await page.getByRole('switch', { name: 'Show archived' }).click();
    await expect(page.getByText('Smoke Category Updated')).toBeVisible();

    await page.getByRole('button', { name: 'Unarchive Smoke Category Updated' }).click();
    await page.getByRole('button', { name: 'Delete Smoke Category Updated' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Smoke Category Updated')).toHaveCount(0);

    // Events CRUD
    await page.getByRole('tab', { name: 'Events' }).click();
    await page.getByRole('button', { name: 'New event' }).click();
    await page.getByLabel('Event name').fill('Smoke GA 2026');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText('Smoke GA 2026')).toBeVisible();

    await page.getByRole('button', { name: 'Edit Smoke GA 2026' }).click();
    await page.getByLabel('Event name').fill('Smoke GA 2026 Edited');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Smoke GA 2026 Edited')).toBeVisible();

    await page.getByRole('button', { name: 'Archive Smoke GA 2026 Edited' }).click();
    await expect(page.getByText('Smoke GA 2026 Edited')).toHaveCount(0);

    await page.getByRole('switch', { name: 'Show archived' }).click();
    await expect(page.getByText('Smoke GA 2026 Edited')).toBeVisible();

    await page.getByRole('button', { name: 'Unarchive Smoke GA 2026 Edited' }).click();
    await page.getByRole('button', { name: 'Delete Smoke GA 2026 Edited' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Smoke GA 2026 Edited')).toHaveCount(0);
  });

  test('5. Email Templates preview renders in sandboxed iframe and sends test email to Mailpit', async ({
    page,
    request,
  }) => {
    await loginViaFakeCas(page, 'admin');
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto('/configurations?tab=emails');
    await expect(page.getByText('notify-new-question')).toBeVisible();
    await expect(page.getByText('notify-voting-open')).toBeVisible();

    // Open first template editor (notify-new-question)
    await page.getByRole('button', { name: 'Edit' }).first().click();
    await page.getByRole('button', { name: 'Preview HTML' }).click();

    const iframe = page.locator('iframe[title="Email HTML preview"]');
    await expect(iframe).toBeVisible();
    expect(await iframe.getAttribute('sandbox')).toBe('');
    const srcDoc = (await iframe.getAttribute('srcdoc')) ?? '';
    expect(srcDoc).toContain('<!doctype html>');

    await page.getByRole('button', { name: 'Send test email' }).click();
    await expect(page.getByText(/Test email sent to admin@esn\.org/)).toBeVisible();

    // Verify Mailpit received the email via its local REST API
    const mailpitRes = await request.get(`${MAILPIT_API_URL}/api/v1/messages`);
    expect(mailpitRes.ok()).toBe(true);
    const mailpitJson = (await mailpitRes.json()) as {
      messages: Array<{ Subject: string; To: Array<{ Address: string }> }>;
    };
    const found = mailpitJson.messages.some((m) =>
      m.To.some((recipient) => recipient.Address === 'admin@esn.org'),
    );
    expect(found).toBe(true);
  });

  test('6. WCAG 2.1 AA accessibility audit (0 critical/serious) and zero third-party requests', async ({
    page,
  }) => {
    const guard = attachThirdPartyGuard(page);

    // Unauthenticated /auth desktop & mobile
    await page.goto('/auth');
    await assertWcagAA(page, '/auth (desktop)');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertWcagAA(page, '/auth (mobile)');
    await page.setViewportSize({ width: 1280, height: 800 });

    // Authenticated pages
    await loginViaFakeCas(page, 'admin');
    await expect(page).toHaveURL(/\/dashboard$/);
    await assertWcagAA(page, '/dashboard (desktop)');

    await page.goto('/profile');
    await assertWcagAA(page, '/profile (desktop)');

    for (const tab of ['general', 'modules', 'access', 'emails', 'categories', 'events']) {
      await page.goto(`/configurations?tab=${tab}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Configurations' })).toBeVisible();
      await assertWcagAA(page, `/configurations?tab=${tab} (desktop)`);
    }

    // Mobile authenticated check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dashboard');
    await assertWcagAA(page, '/dashboard (mobile)');
    await page.goto('/configurations?tab=general');
    await assertWcagAA(page, '/configurations (mobile)');

    guard.assertNoThirdPartyRequests();
  });
});
