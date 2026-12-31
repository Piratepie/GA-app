import {
  assertWcagAA,
  createEvent,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };
const ORGANISATIONS = '/api/v1/national-organisations';

test.describe('Tier 1 — F75: Signing a delegation in the app', () => {
  test('T1-F75-01: A colleague registers, the legal representative signs on a phone, the team confirms @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const netherlands = await adminClient.post<{ id: string }>(ORGANISATIONS, {
      code: 'NL',
      name: 'Netherlands',
      sectionCount: 10,
      hasVotingRight: true,
    });
    const event = await createEvent(adminClient);
    await adminClient.put(`/api/v1/events/${event.id}`, {
      name: event.name,
      startsOn: futureIso(30 * 24 * 60).slice(0, 10),
    });
    const url = `${e2eEnv.baseUrl}/voting/delegates?event=${event.id}`;
    const [colleagueContext, phoneContext] = await Promise.all([
      browser.newContext(),
      browser.newContext({ viewport: PHONE, hasTouch: true }),
    ]);
    try {
      const [colleague, phone] = await Promise.all([
        colleagueContext.newPage(),
        phoneContext.newPage(),
      ]);
      await Promise.all([
        loginAs(page, PERSONAS.admin.id),
        loginAs(colleague, 'rep_nl'),
        loginAs(phone, 'voter_nl'),
      ]);

      // A member of the board fills it in, without a letter.
      await colleague.goto(url);
      await colleague.getByRole('link', { name: 'Register', exact: true }).click();
      await colleague.getByLabel('Add a delegate').fill('voter_nl');
      await colleague.getByRole('button', { name: /Vera/ }).first().click();
      await colleague.getByRole('button', { name: 'Save, then sign' }).click();
      await expect(colleague.getByText('To be signed')).toBeVisible();

      // The team sees it, but cannot confirm it yet.
      await page.goto(url);
      await expect(
        page.getByRole('listitem').filter({ hasText: 'Waiting for a signature' }),
      ).toContainText('1');
      const row = page.getByRole('button', { name: 'Netherlands', exact: true });
      await row.click();
      await expect(page.getByRole('button', { name: 'Confirm: Netherlands' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Send back: Netherlands' })).toBeVisible();

      // The legal representative reads it and signs.
      await phone.goto(url);
      await phone.getByRole('button', { name: 'Sign: Netherlands' }).click();
      const dialog = phone.getByRole('dialog');
      await expect(dialog).toContainText('I sign this as the legal representative of Netherlands.');
      const sign = dialog.getByRole('button', { name: 'Sign', exact: true });
      await dialog.getByLabel('Your full name').fill('Vera van Voorbeeld');
      await expect(sign).toBeDisabled();
      await dialog.getByLabel('I am the legal representative of Netherlands').check();
      await assertWcagAA(phone, 'Signing a delegation on a phone');

      // Meanwhile the colleague adds a delegate, so the text on the phone is an old one.
      const details = { name: 'Netherlands', exact: true };
      await colleague.getByRole('button', details).click();
      await colleague.getByRole('link', { name: 'Edit: Netherlands' }).click();
      await colleague.getByLabel('Add a delegate').fill('rep_nl');
      await colleague.getByRole('button', { name: /Ruben/ }).first().click();
      await colleague.getByRole('button', { name: 'Save, then sign' }).click();
      // The form closes, and the details below it show the change.
      await expect(colleague.getByText('Ruben Representative, ESN Maastricht')).toBeVisible();
      await sign.click();
      await expect(dialog).toContainText('Somebody else changed this registration');
      await expect(dialog).not.toContainText('Ruben');
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await phone.getByRole('button', { name: 'Sign: Netherlands' }).click();
      await expect(dialog).toContainText('Ruben Representative');
      await expect(sign).toBeDisabled();
      await dialog.getByLabel('I am the legal representative of Netherlands').check();
      await dialog.getByLabel('Your full name').fill('Vera van Voorbeeld');
      await sign.click();
      await expect(phone.getByText('Waiting for a check')).toBeVisible();
      await phone.getByRole('button', details).click();
      await expect(phone.getByText('Signed in the app by')).toBeVisible();

      // The team opens the sealed PDF and confirms.
      await page.reload();
      await row.click();
      const letter = page.getByRole('link', { name: 'delegation-NL.pdf' });
      const file = await page.request.get(
        new URL((await letter.getAttribute('href')) ?? '', e2eEnv.baseUrl).href,
      );
      expect((await file.body()).subarray(0, 5).toString()).toBe('%PDF-');
      await page.getByRole('button', { name: 'Confirm: Netherlands' }).click();
      await expect(page.getByText('The registration is confirmed.')).toBeVisible();
    } finally {
      await Promise.all([colleagueContext.close(), phoneContext.close()]);
      const { body } = await adminClient.get<{ delegations: { id: string }[] }>(
        `/api/v1/delegations?eventId=${event.id}`,
      );
      for (const { id } of body.delegations) await adminClient.delete(`/api/v1/delegations/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
      if (netherlands.status === 201) {
        await adminClient.delete(`${ORGANISATIONS}/${netherlands.body.id}`);
      }
    }
  });
});
