import {
  assertWcagAA,
  createEvent,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };
const ORGANISATIONS = '/api/v1/national-organisations';

test.describe('Tier 1 — F77: Regional coordinators', () => {
  test('T1-F77-01: An administrator makes a region, and its coordinator follows the registrations @m6 @ui @wcag', async ({
    adminClient,
    clientAs,
    browser,
    page,
  }) => {
    const name = uniqueRunId('Region');
    // Codes that no country has, so that this never touches a real list.
    const organisations: string[] = [];
    for (const code of ['QR', 'QS']) {
      const created = await adminClient.post<{ id: string }>(ORGANISATIONS, {
        code,
        name: `Regionland ${code}`,
        sectionCount: 3,
        hasVotingRight: true,
      });
      expect(created.status).toBe(201);
      organisations.push(created.body.id);
    }
    const event = await createEvent(adminClient);
    await adminClient.put(`/api/v1/events/${event.id}`, {
      name: event.name,
      startsOn: futureIso(30 * 24 * 60).slice(0, 10),
    });
    await clientAs('delegateNL');
    const registered = await adminClient.put<{ id: string }>(
      `/api/v1/delegations/${event.id}/${organisations[0]}`,
      { delegateIds: [PERSONAS.delegateNL.id], votingDelegateId: PERSONAS.delegateNL.id },
    );
    expect(registered.status).toBe(200);
    const phoneContext = await browser.newContext({ viewport: PHONE, hasTouch: true });
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=regions`);
      await page.getByRole('button', { name: 'New region' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Name of the region').fill(name);
      await dialog.getByLabel('Coordinators', { exact: true }).fill(PERSONAS.delegateIT.id);
      await dialog.getByLabel('Regionland QR').check();
      await dialog.getByLabel('Regionland QS').check();
      await assertWcagAA(page, 'New region');
      await dialog.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('Region saved.')).toBeVisible();
      await expect(page.getByText('Regionland QR, Regionland QS')).toBeVisible();
      await assertWcagAA(page, 'Regions');

      const phone = await phoneContext.newPage();
      await loginAs(phone, PERSONAS.delegateIT.id);
      await phone.goto(`${e2eEnv.baseUrl}/voting/delegates?event=${event.id}`);
      await expect(phone.getByRole('heading', { name })).toBeVisible();
      await expect(phone.getByText('1 of 2 National Organisations are confirmed.')).toBeVisible();
      await expect(phone.getByText('Regionland QS')).toBeVisible();
      await expect(phone.getByText('Not registered yet')).toBeVisible();
      await phone.getByRole('button', { name: 'Regionland QR' }).click();
      await expect(phone.getByRole('term').filter({ hasText: 'Casts the vote' })).toBeVisible();
      // Only looking.
      await expect(phone.getByRole('button', { name: /Confirm|Send back/ })).toHaveCount(0);
      await expect(phone.getByRole('link', { name: /Edit|Enter/ })).toHaveCount(0);
      await assertWcagAA(phone, 'The registrations of a region on a phone');
    } finally {
      await phoneContext.close();
      const { body } = await adminClient.get<{ regions: { id: string; name: string }[] }>(
        '/api/v1/regions',
      );
      for (const region of body.regions) {
        if (region.name === name) await adminClient.delete(`/api/v1/regions/${region.id}`);
      }
      await adminClient.delete(`/api/v1/delegations/${registered.body.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
      for (const id of organisations) await adminClient.delete(`${ORGANISATIONS}/${id}`);
    }
  });
});
