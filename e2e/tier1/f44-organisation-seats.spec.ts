import {
  type ApiClient,
  assertWcagAA,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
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

test.describe('Tier 1 — F44: Seats of the National Organisations', () => {
  test('T1-F44-01: One click gives every National Organisation with the right to vote its seat and weight @m6 @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    await removeTestOrganisations(adminClient);
    const event = await createEvent(adminClient, uniqueRunId('Weights GA'));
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
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage?tab=voters`);
      await page.getByRole('link', { name: 'Voters of the assembly' }).click();
      await page.getByRole('button', { name: 'Add voters' }).click();
      const dialog = page.getByRole('dialog', { name: 'Add voters' });
      await dialog
        .getByRole('button', { name: 'Add or update all National Organisations' })
        .click();
      await expect(page.getByText(/^Saved\. The list now has/).first()).toBeVisible();
      await assertWcagAA(page, 'Voters with their weights');

      const { body } = await adminClient.get<{
        tickets: { voterIdentifier: string; weight: number }[];
      }>(`/api/v1/voting-sessions/${session.id}`);
      const weightOf = (code: string) =>
        body.tickets.find((seat) => seat.voterIdentifier === code)?.weight ?? 0;
      expect(weightOf('QA')).toBeGreaterThan(0);
      expect(weightOf('QB')).toBeGreaterThan(weightOf('QA'));
      expect(weightOf('QC')).toBe(0);
    } finally {
      await deleteVotingSession(adminClient, session.id);
      await adminClient.delete(`/api/v1/events/${event.id}`);
      await removeTestOrganisations(adminClient);
    }
  });
});
