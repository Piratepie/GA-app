import {
  type ApiClient,
  assertWcagAA,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };
const ORGANISATIONS = '/api/v1/national-organisations';
const COUNTRIES = { ES: 'Spain', PT: 'Portugal', EE: 'Estonia' };

/** The ids of the countries by code, and which of them were not there yet. */
async function addCountries(admin: ApiClient) {
  const added: string[] = [];
  for (const [code, name] of Object.entries(COUNTRIES)) {
    const created = await admin.post<{ id: string }>(ORGANISATIONS, {
      code,
      name,
      sectionCount: 10,
      hasVotingRight: true,
    });
    if (created.status === 201) added.push(created.body.id);
  }
  const { body } = await admin.get<{ organisations: { id: string; code: string }[] }>(
    ORGANISATIONS,
  );
  const ids = Object.fromEntries(body.organisations.map(({ code, id }) => [code, id]));
  return { ids, added };
}

test.describe('Tier 1 — F68: Voting with proxies', () => {
  test('T1-F68-01: One delegate votes on a phone for their own country and two others @ui @wcag', async ({
    adminClient,
    clientAs,
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const { ids, added } = await addCountries(adminClient);
    const event = await createEvent(adminClient);
    const vote = await createVotingSession(adminClient, {
      name: 'Budget with two proxies',
      type: 'FORM_SECRET',
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    });
    const path = `/api/v1/voting-sessions/${vote.id}`;
    const phoneContext = await browser.newContext({ viewport: PHONE, hasTouch: true });
    try {
      // Only who has signed in before can be a delegate
      const holder = await clientAs('proxyES');
      await clientAs('repES');
      const register = (code: string, voter: object) =>
        adminClient.put<{ id: string }>(`/api/v1/delegations/${event.id}/${ids[code]}`, voter);
      const proxy = { delegateIds: [], proxyOrganisationId: ids.ES };
      const prepared = [
        await register('ES', {
          delegateIds: [PERSONAS.proxyES.id, PERSONAS.repES.id],
          votingDelegateId: PERSONAS.proxyES.id,
        }),
        ...(await Promise.all(
          ['PT', 'EE'].map(async (code) => {
            const { body } = await register(code, proxy);
            return holder.post(`/api/v1/delegations/${body.id}/proxy-answer`, {
              answer: 'ACCEPTED',
            });
          }),
        )),
        await adminClient.put(`${path}/ballots`, {
          ballots: [{ text: 'The budget', majorityType: 'SIMPLE', options: ['Approve', 'Reject'] }],
        }),
        await adminClient.post(`/api/v1/seat-lists/${vote.id}/seats`, {
          voters: Object.entries(COUNTRIES).map(([code, name]) => ({
            voterIdentifier: code,
            label: name,
          })),
        }),
      ];
      expect(prepared.map(({ status }) => status)).toEqual([200, 200, 200, 200, 201]);

      // The team gives the seats to who was registered
      await loginViaCasUI(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/voters?event=${event.id}`);
      const registered = 'Registered delegates and proxies';
      await page.getByRole('button', { name: registered }).click();
      await page
        .getByRole('dialog', { name: registered })
        .getByRole('button', { name: 'Give them their seats' })
        .click();
      await expect(page.getByText(`Paula Proxy (${PERSONAS.proxyES.id})`)).toHaveCount(3);
      await assertWcagAA(page, 'Voter list with proxies');
      const started = await adminClient.post(`${path}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      expect(started.status).toBe(200);

      const phone = await phoneContext.newPage();
      await loginViaCasUI(phone, PERSONAS.proxyES.id);
      await phone.goto(`${e2eEnv.baseUrl}/voting/${vote.id}`);
      await assertWcagAA(phone, 'Ballot of somebody with three seats');
      const seats = phone.getByRole('group', { name: 'Choose the seat you are voting for' });
      for (const [country, choice] of [
        ['Spain', 'Approve'],
        ['Portugal', 'Reject'],
        ['Estonia', 'Approve'],
      ] as const) {
        await seats.getByRole('button', { name: country }).click();
        await phone.getByRole('radio', { name: choice }).check();
        await phone.getByRole('button', { name: 'Submit vote' }).click();
        await phone.getByRole('button', { name: 'Confirm vote' }).click();
        await expect(seats.getByRole('button', { name: `${country} Voted` })).toBeVisible();
      }

      expect((await adminClient.post(`${path}/stop`)).status).toBe(200);
      expect((await adminClient.post(`${path}/publish-results`)).status).toBe(200);
      const { body: results } = await adminClient.get<{
        ballots: { options: { label: string; weight: number }[] }[];
      }>(`${path}/results`);
      expect(results.ballots[0]?.options).toMatchObject([
        { label: 'Approve', weight: 2 },
        { label: 'Reject', weight: 1 },
      ]);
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
