import {
  type ApiClient,
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  loginViaCasUI,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };
const ORGANISATIONS = '/api/v1/national-organisations';
const LETTER = { name: 'letter.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') };

/** The organisations of two test users. Returns the ones that were not there yet. */
async function addOrganisations(admin: ApiClient): Promise<string[]> {
  const added: string[] = [];
  for (const { sectionCode, country } of [PERSONAS.dashMgr, PERSONAS.delegateIT]) {
    const created = await admin.post<{ id: string }>(ORGANISATIONS, {
      code: sectionCode.slice(0, 2),
      name: country,
      sectionCount: 10,
      hasVotingRight: true,
    });
    if (created.status === 201) added.push(created.body.id);
  }
  return added;
}

test.describe('Tier 1 — F47: Delegates and proxies', () => {
  test('T1-F47-01: An NO registers on a phone, the team checks it, and the seats follow @m6 @ui @wcag', async ({
    adminClient,
    clientAs,
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const guard = attachZeroThirdPartyGuard(page);
    const added = await addOrganisations(adminClient);
    const event = await createEvent(adminClient);
    await adminClient.put(`/api/v1/events/${event.id}`, {
      name: event.name,
      startsOn: futureIso(30 * 24 * 60).slice(0, 10),
    });
    const vote = await createVotingSession(adminClient, {
      name: 'Budget with a proxy',
      type: 'FORM_SECRET',
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    });
    await adminClient.post(`/api/v1/seat-lists/${vote.id}/seats`, {
      voters: [
        { voterIdentifier: 'NL', label: 'Netherlands' },
        { voterIdentifier: 'IT', label: 'Italy' },
      ],
    });
    const url = `${e2eEnv.baseUrl}/voting/delegates?event=${event.id}`;
    const phoneContext = await browser.newContext({ viewport: PHONE, hasTouch: true });
    try {
      // Only who has signed in before can be found.
      await clientAs('delegateNL');
      const phone = await phoneContext.newPage();
      await Promise.all([
        loginViaCasUI(page, PERSONAS.admin.id),
        loginAs(phone, PERSONAS.dashMgr.id),
      ]);

      // The national board registers on a phone.
      await phone.goto(url);
      await phone.getByRole('link', { name: 'Register', exact: true }).click();
      await phone.getByLabel('Add a delegate').fill('nora');
      await phone.getByRole('button', { name: /Nora Delegate/ }).click();
      const letterTab = phone.getByRole('tab', { name: 'Signed letter' });
      if (await letterTab.isVisible()) await letterTab.click();
      const download = phone.waitForEvent('download');
      await phone.getByRole('link', { name: 'Download template' }).last().click();
      expect((await download).suggestedFilename()).toContain('Vote Delegation - Netherlands.docx');
      await phone.getByLabel('Signed letter').setInputFiles(LETTER);
      await expect(phone.getByText('letter.pdf')).toBeVisible();
      await assertWcagAA(phone, 'Registering delegates on a phone');
      await phone.getByRole('button', { name: 'Send to the GA team' }).click();
      await expect(phone.getByText('To check')).toBeVisible();
      await assertWcagAA(phone, 'Own registration on a phone');

      // The team sends it back once, then confirms it.
      await page.goto(url);
      const netherlands = page.getByRole('button', { name: 'Netherlands', exact: true });
      await expect(page.getByRole('listitem').filter({ has: netherlands })).toContainText(
        'Nora Delegate',
      );
      await netherlands.click();
      await page.getByRole('button', { name: 'Send back: Netherlands' }).click();
      await page.getByLabel('What has to change').fill('The signature is missing.');
      await assertWcagAA(page, 'Sending a registration back');
      await page.getByRole('dialog').getByRole('button', { name: 'Send back' }).click();
      await expect(page.getByRole('button', { name: 'Sent back 1' })).toBeVisible();
      await phone.reload();
      await expect(phone.getByText('The signature is missing.')).toBeVisible();
      await phone.getByRole('link', { name: 'Edit: Netherlands' }).click();
      await phone.getByLabel('Signed letter').setInputFiles(LETTER);
      await phone.getByRole('button', { name: 'Send to the GA team' }).click();
      await expect(phone.getByText('To check')).toBeVisible();
      await page.reload();
      await netherlands.click();
      await expect(page.getByRole('link', { name: 'letter.pdf' })).toBeVisible();
      await page.getByRole('button', { name: 'Confirm: Netherlands' }).click();
      await expect(page.getByText('The registration is confirmed.')).toBeVisible();

      // Italy sent its proxy on paper, and the team enters it.
      await page.getByRole('link', { name: 'Enter: Italy' }).click();
      await page.getByText('Another National Organisation, by proxy').click();
      await page.getByLabel('National Organisation that votes for you').selectOption('Netherlands');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('Proxy: Netherlands')).toBeVisible();
      await expect(page.getByText('To be accepted')).toBeVisible();
      await assertWcagAA(page, 'Registrations for the team');

      // The Netherlands gets a notification and accepts the proxy on the phone.
      await phone.goto(`${e2eEnv.baseUrl}/notifications`);
      await phone.getByRole('link', { name: /You are asked to hold a proxy/ }).click();
      await phone.getByRole('button', { name: 'Accept: Italy' }).click();
      await expect(phone.getByRole('dialog')).toBeVisible();
      await assertWcagAA(phone, 'Accepting a proxy on a phone');
      await phone.getByRole('dialog').getByRole('button', { name: 'Accept', exact: true }).click();
      await phone.getByRole('button', { name: 'Italy', exact: true }).click();
      await expect(phone.getByText('Proxy accepted by')).toBeVisible();
      await page.reload();
      await expect(page.getByText('To be accepted')).toHaveCount(0);

      // One person now holds both seats of the vote.
      await page.goto(`${e2eEnv.baseUrl}/voting/voters?event=${event.id}`);
      const registered = 'Registered delegates and proxies';
      await page.getByRole('button', { name: registered }).click();
      const seats = page.getByRole('dialog', { name: registered });
      await expect(seats.getByText('proxy: Netherlands')).toBeVisible();
      await assertWcagAA(page, 'Voter list that differs from the registrations');
      await seats.getByRole('button', { name: 'Give them their seats' }).click();
      await expect(seats).toBeHidden();
      await expect(page.getByText('The seats now follow the registrations.')).toBeVisible();
      await expect(page.getByText(`Nora Delegate (${PERSONAS.delegateNL.id})`)).toHaveCount(2);
      guard.assertNoThirdPartyRequests();
    } finally {
      await phoneContext.close();
      await deleteVotingSession(adminClient, vote.id);
      const { body } = await adminClient.get<{ delegations: { id: string }[] }>(
        `/api/v1/delegations?eventId=${event.id}`,
      );
      for (const { id } of body.delegations) await adminClient.delete(`/api/v1/delegations/${id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
      for (const id of added) await adminClient.delete(`${ORGANISATIONS}/${id}`);
    }
  });
});
