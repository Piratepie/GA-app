import {
  assertWcagAA,
  createOpportunity,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

/** A month where no other test plans anything. */
const DAY = '2031-08-14';

test.describe('Tier 1 — F51: Calendar', () => {
  test('T1-F51-01: A deadline about an opportunity shows in the month, on a phone and on the opportunity @m6 @ui @a11y', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const run = uniqueRunId('cal');
    const name = `Send your motivation ${run}`;
    const position = `Treasurer ${run}`;
    const manager = await clientAs('dashboardMgr');
    const opportunity = await createOpportunity(adminClient, {
      name: position,
      content: '<p>Join the board</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: futureIso(-60),
      willCloseAt: `${DAY}T10:00:00Z`,
    });
    const managerContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const memberContext = await browser.newContext({
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await managerContext.newPage();
    const phone = await memberContext.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.dashboardMgr.id);
      await page.goto(`${e2eEnv.baseUrl}/calendar?day=${DAY}`);
      const month = page.getByRole('table', { name: /August 2031/ });
      // The app adds this one by itself
      await expect(
        month.getByRole('link', { name: `Applications close: ${position}` }),
      ).toBeVisible();
      // The filters stay out of the way, also on a laptop
      await expect(page.getByLabel('Type')).toBeHidden();
      await page.getByRole('button', { name: 'Filters' }).click();
      await page.getByLabel('Type').selectOption('Deadline');
      await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeVisible();
      await assertWcagAA(page, 'Month on a laptop');
      await page.getByLabel('Type').selectOption('');

      await page.getByRole('link', { name: 'Add to calendar' }).click();
      await page.getByLabel('Type').selectOption('Deadline');
      await page.getByLabel('Title').fill(name);
      await page.getByRole('switch', { name: 'Whole days, without a time' }).click();
      await expect(page.getByLabel('First day')).toHaveValue(DAY);
      await page.getByLabel('Who is this for?').fill('Candidates');
      await page.getByLabel('Kind').selectOption('Opportunity');
      await page.getByLabel('Item').selectOption(position);
      await assertWcagAA(page, 'Calendar form');
      await page.getByRole('button', { name: 'Create' }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await page.getByRole('link', { name: 'Back to the calendar' }).click();
      await expect(month.getByRole('link', { name })).toBeVisible();

      await loginViaCasUI(phone, PERSONAS.delegateNL.id);
      await phone.goto(`${e2eEnv.baseUrl}/dashboard`);
      const phoneNav = phone.getByRole('navigation', { name: 'Mobile bottom navigation' });
      await phoneNav.getByRole('button', { name: 'More' }).click();
      await phoneNav.getByRole('link', { name: 'Calendar' }).click();
      await expect(phone.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible();
      await expect(phone.getByRole('link', { name: 'Add to calendar' })).toHaveCount(0);
      await phone.goto(`${e2eEnv.baseUrl}/calendar?day=2031-08-01`);
      await phone.getByRole('button', { name: /14.*2 items/ }).click();
      await assertWcagAA(phone, 'Month on a phone');
      await phone.getByRole('link', { name, exact: true }).click();
      await expect(phone.getByText('Candidates')).toBeVisible();
      await phone.getByRole('link', { name: `Opportunity: ${position}` }).click();
      await expect(phone.getByRole('heading', { level: 1, name: position })).toBeVisible();
      await expect(phone.getByRole('heading', { name: 'In the calendar' })).toBeVisible();
      await expect(phone.getByRole('link', { name, exact: true })).toBeVisible();
    } finally {
      await managerContext.close();
      await memberContext.close();
      const { body } = await manager.get<{ items: { id: string; source: string }[] }>(
        `/api/v1/calendar/linked?type=OPPORTUNITY&id=${opportunity.id}`,
      );
      for (const { id } of body.items) await manager.delete(`/api/v1/calendar/${id}`);
      await adminClient.delete(`/api/v1/opportunities/${opportunity.id}`);
    }
  });
});
