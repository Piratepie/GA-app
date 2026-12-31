import { assertWcagAA, e2eEnv, expect, loginViaCasUI, PERSONAS, test } from '../fixtures/index.js';

/** The practice server (fake-cas) answers instead of Google. */
const ADDRESS =
  'https://calendar.google.com/calendar/ical/practice%40group.calendar.google.com/public/basic.ics';
const UNKNOWN = ADDRESS.replace('practice', 'unknown');

test.describe('Tier 1 — F69: Google Calendar', () => {
  test('T1-F69-01: The team links a Google Calendar, everybody sees its events, and nobody can change them @m6 @ui @a11y', async ({
    browser,
    clientAs,
  }) => {
    const manager = await clientAs('dashboardMgr');
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const memberContext = await browser.newContext({
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const phone = await memberContext.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.dashboardMgr.id);
      await page.goto(`${e2eEnv.baseUrl}/calendar`);
      await page.getByRole('button', { name: 'Connect a calendar' }).click();
      await page.getByRole('button', { name: 'Show a Google Calendar in this app' }).click();
      await expect(page.getByLabel('Address of the calendar')).toBeVisible();
      const helpTitle = 'Where do I find the address?';
      await page.getByText(helpTitle, { exact: true }).click();
      await expect(page.getByText(/Secret address in iCal format/)).toBeVisible();
      await assertWcagAA(page, 'Google Calendar setup help');

      await page.getByLabel('Address of the calendar').fill(UNKNOWN);
      await page.getByLabel('Name in the app').fill('Organisers');
      await page.getByRole('button', { name: 'Link calendar' }).click();
      await expect(page.getByText(/Google does not know this calendar/)).toBeVisible();
      await page.getByLabel('Address of the calendar').fill(ADDRESS);
      await page.getByRole('button', { name: 'Link calendar' }).click();
      await expect(page.getByLabel('Address of the calendar')).toHaveCount(0);
      await page.getByRole('button', { name: 'Link another calendar' }).click();
      await expect(page.getByLabel('Address of the calendar')).toBeFocused();
      await expect(page.getByLabel('Address of the calendar')).toHaveValue('');
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Organisers', exact: true })).toBeVisible();
      const actions = page.getByRole('button', { name: 'More actions: Organisers' });
      await actions.click();
      await page.getByRole('button', { name: 'Update now' }).click();
      await expect(page.getByText('“Organisers” is up to date.')).toBeVisible();

      await page.getByLabel('Label of its events').selectOption('Deadline');
      await expect(page.getByText('The label of “Organisers” is changed.')).toBeVisible();
      await expect(page.getByLabel('Label of its events')).toHaveValue('DEADLINE');
      await assertWcagAA(page, 'Google Calendars with a linked calendar');

      await loginViaCasUI(phone, PERSONAS.delegateNL.id);
      await phone.goto(`${e2eEnv.baseUrl}/calendar?view=list`);
      await expect(
        phone.getByRole('link', { name: 'Call of the organisers' }).first(),
      ).toBeVisible();
      await expect(phone.getByText('Dentist')).toHaveCount(0);
      await assertWcagAA(phone, 'List with events from Google');
      await expect(phone.getByText('Deadline', { exact: true }).first()).toBeVisible();
      await phone.getByRole('link', { name: 'Visit to the venue' }).click();
      await expect(
        phone.getByRole('heading', { level: 1, name: 'Visit to the venue' }),
      ).toBeVisible();
      await expect(phone.getByText('From the Google Calendar “Organisers”')).toBeVisible();
      await expect(phone.getByText('floor plan')).toBeVisible();
      await phone.goto(`${e2eEnv.baseUrl}/calendar/google`);
      // A member gets the window for their own calendar only
      await expect(phone.getByRole('dialog', { name: 'Connect a calendar' })).toBeVisible();
      await expect(phone.getByLabel('Address of the calendar')).toHaveCount(0);

      // Also the team changes it in Google Calendar only
      await page.goto(`${e2eEnv.baseUrl}/calendar?view=list`);
      await page.getByRole('link', { name: 'Visit to the venue' }).click();
      await expect(page.getByText('floor plan')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);

      await page.goto(`${e2eEnv.baseUrl}/calendar/google`);
      await actions.click();
      await page.getByRole('button', { name: 'Unlink' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Unlink' }).click();
      await expect(page.getByLabel('Address of the calendar')).toBeVisible();
      await phone.goto(`${e2eEnv.baseUrl}/calendar?view=list`);
      await expect(phone.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible();
      await expect(phone.getByText('Visit to the venue')).toHaveCount(0);
    } finally {
      await context.close();
      await memberContext.close();
      const { body } = await manager.get<{ calendars: { id: string }[] }>(
        '/api/v1/calendar/google',
      );
      for (const { id } of body.calendars) await manager.delete(`/api/v1/calendar/google/${id}`);
    }
  });
});
