import {
  assertWcagAA,
  createOpportunity,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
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
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await managerContext.newPage();
    const phone = await memberContext.newPage();
    try {
      await loginAs(page, PERSONAS.dashboardMgr.id);
      await page.goto(`${e2eEnv.baseUrl}/calendar?day=${DAY}`);
      const month = page.getByRole('table', { name: /August 2031/ });
      // The app adds this one by itself
      const closes = month.getByRole('button', { name: `Applications close: ${position}` });
      await expect(closes).toBeVisible();
      // What it is opens above the month
      await closes.click();
      const about = page.getByRole('dialog', { name: `Applications close: ${position}` });
      await expect(about.getByRole('link', { name: 'Open', exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(closes).toBeFocused();
      // An empty day opens the form with that day filled in
      await month.getByRole('link', { name: /^New on .*August 15/ }).click();
      await expect(page.getByRole('dialog', { name: 'Add to calendar' })).toBeVisible();
      await page.keyboard.press('Escape');
      await assertWcagAA(page, 'Month on a laptop');
      await expect(page).toHaveURL(`${e2eEnv.baseUrl}/calendar?day=${DAY}`);

      const add = page.getByRole('link', { name: 'Add to calendar' });
      const range = page.url();
      await add.click();
      const form = page.getByRole('dialog', { name: 'Add to calendar' });
      await form.getByLabel('Title').fill('Unsaved');
      page.once('dialog', (confirmation) => confirmation.dismiss());
      await page.keyboard.press('Escape');
      await expect(form.getByLabel('Title')).toHaveValue('Unsaved');
      page.once('dialog', (confirmation) => confirmation.accept());
      await page.keyboard.press('Escape');
      await expect(page).toHaveURL(range);
      await expect(add).toBeFocused();
      await add.click();
      await form.getByLabel('Type').selectOption('Deadline');
      await form.getByLabel('Title').fill(name);
      await form.getByRole('switch', { name: 'Whole days, without a time' }).click();
      await expect(form.getByLabel('First day')).toHaveValue(DAY);
      await form.getByRole('textbox', { name: 'More information' }).fill('One page is enough');
      await expect(form.getByLabel('Who is this for?')).toBeHidden();
      const details = form.getByRole('tab', { name: 'Links and e-mail (optional)' });
      await details.click();
      await form.getByLabel('Who is this for?').fill('Candidates');
      await form.getByLabel('Kind').selectOption('Call');
      await form.getByLabel('Item').selectOption(position);
      await form.getByRole('tab', { name: 'Calendar entry' }).click();
      await expect(form.getByLabel('Title')).toHaveValue(name);
      await details.click();
      await expect(form.getByLabel('Who is this for?')).toHaveValue('Candidates');
      await assertWcagAA(page, 'Calendar form');
      await form.getByRole('button', { name: 'Create' }).click();
      // Back in the month, where the window over it is complete
      await month.getByRole('button', { name }).click();
      const written = page.getByRole('dialog', { name });
      await expect(written.getByText('One page is enough')).toBeVisible();
      await expect(written.getByRole('link', { name: 'Edit' })).toBeVisible();
      await written.getByRole('button', { name: `Delete: ${name}` }).click();
      const question = page.getByRole('dialog', { name: `Delete ${name}?` });
      await assertWcagAA(page, 'Deleting an entry from the month');
      await question.getByRole('button', { name: 'Cancel' }).click();
      await expect(question).toHaveCount(0);
      await expect(written).toBeVisible();
      await page.keyboard.press('Escape');

      await loginAs(phone, PERSONAS.delegateNL.id);
      await phone.goto(`${e2eEnv.baseUrl}/dashboard`);
      const phoneNav = phone.getByRole('navigation', { name: 'Mobile bottom navigation' });
      await phoneNav.getByRole('button', { name: 'More' }).click();
      await phoneNav.getByRole('link', { name: 'Calendar' }).click();
      await expect(phone.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible();
      await expect(phone.getByRole('link', { name: 'Add to calendar' })).toHaveCount(0);
      await phone.goto(`${e2eEnv.baseUrl}/calendar?day=2031-08-01`);
      const view = phone.getByRole('group', { name: 'Show', exact: true });
      const monthView = view.getByRole('button', { name: 'Month' });
      await expect(monthView).toHaveAttribute('aria-pressed', 'true');
      await view.getByRole('button', { name: 'Upcoming' }).click();
      await expect(phone.getByRole('table')).toHaveCount(0);
      await monthView.click();
      await phone.getByRole('button', { name: 'Previous month' }).click();
      await expect(phone.getByRole('table', { name: /July 2031/ })).toBeVisible();
      await phone.getByRole('button', { name: 'Next month' }).click();
      await phone.getByRole('button', { name: /14.*2 items/ }).click();
      await assertWcagAA(phone, 'Month on a phone');
      await phone
        .getByRole('dialog', { name: /August 14/ })
        .getByRole('button', { name })
        .click();
      await expect(phone.getByRole('dialog').getByText('Candidates')).toBeVisible();
      await phone.getByRole('link', { name: `Call: ${position}` }).click();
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
