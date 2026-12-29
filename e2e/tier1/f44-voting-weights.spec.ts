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
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

const LIST = '/api/v1/national-organisations';
const CODES = ['QA', 'QB', 'QC'];

async function removeTestOrganisations(admin: ApiClient) {
  const { body } = await admin.get<{ organisations: { id: string; code: string }[] }>(LIST);
  for (const { id, code } of body.organisations) {
    if (CODES.includes(code)) await admin.delete(`${LIST}/${id}`);
  }
}

test.describe('Tier 1 — F44: Voting weights', () => {
  test('T1-F44-01: The team publishes the weights, members read them, and a vote uses them @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    const guard = attachZeroThirdPartyGuard(page);
    await removeTestOrganisations(adminClient);
    const event = await createEvent(adminClient, uniqueRunId('Weights GA'));
    await adminClient.put(`/api/v1/events/${event.id}`, {
      name: event.name,
      startsOn: futureIso(20 * 24 * 60).slice(0, 10),
    });
    for (const [index, code] of CODES.entries()) {
      const { status } = await adminClient.post(LIST, {
        code,
        name: `Testland ${code}`,
        sectionCount: index + 1,
        hasVotingRight: code !== 'QC',
      });
      expect(status).toBe(201);
    }
    const session = await createVotingSession(adminClient, {
      name: uniqueRunId('Budget'),
      type: 'FORM_SECRET',
      isWeighted: true,
      eventId: event.id,
      publishedSince: null,
    });
    const path = `${e2eEnv.baseUrl}/voting/weights?event=${event.id}`;
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(path);
      await expect(page.getByText('not published yet')).toBeVisible();
      await page.getByRole('button', { name: 'Publish weights' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Publish weights' }).click();
      const table = page.getByRole('table', { name: `Voting weights for ${event.name}` });
      await expect(table.getByRole('row', { name: /Testland QA/ })).toBeVisible();
      await expect(table.getByText('Testland QC')).toHaveCount(0);
      await assertWcagAA(page, 'Voting weights');

      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage`);
      await page.getByRole('tab', { name: 'Voters' }).click();
      await page.getByRole('button', { name: 'Add voters' }).click();
      const weightsDialog = page.getByRole('dialog', { name: 'Add voters' });
      await weightsDialog
        .getByRole('button', { name: 'Add all NOs with their voting weight' })
        .click();
      await expect(weightsDialog.getByText('match the published voting weights')).toBeVisible();
      await assertWcagAA(page, 'Voters tab with the weights');

      const weights = await adminClient.get<{
        published: { rows: { code: string; weight: number }[] };
      }>(`/api/v1/voting-weights/${event.id}`);
      const roll = await adminClient.get<{
        tickets: { voterIdentifier: string; weight: number }[];
      }>(`/api/v1/voting-sessions/${session.id}/voters`);
      const seats = roll.body.tickets.map((seat) => [seat.voterIdentifier, seat.weight]);
      expect(Object.fromEntries(seats)).toEqual(
        Object.fromEntries(
          weights.body.published.rows
            .filter((row) => row.weight > 0)
            .map((row) => [row.code, row.weight]),
        ),
      );

      const context = await browser.newContext();
      const memberPage = await context.newPage();
      await loginAs(memberPage, PERSONAS.delegateNL.id);
      await memberPage.goto(path);
      await expect(memberPage.getByRole('row', { name: /Testland QB/ })).toBeVisible();
      await expect(memberPage.getByRole('link', { name: 'Download Excel' })).toBeVisible();
      await expect(memberPage.getByRole('button', { name: /Publish/ })).toHaveCount(0);
      await context.close();
      guard.assertNoThirdPartyRequests();
    } finally {
      await deleteVotingSession(adminClient, session.id);
      await adminClient.delete(`/api/v1/voting-weights/${event.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
      await removeTestOrganisations(adminClient);
    }
  });
});
