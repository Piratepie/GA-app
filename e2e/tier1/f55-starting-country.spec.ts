import {
  type ApiClient,
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  openInRoom,
  PERSONAS,
  pastIso,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

interface Answer {
  organisations: { code: string; name: string }[];
  picks: { name: string }[];
}

const ORGANISATIONS = '/api/v1/national-organisations';
/** Made-up codes, because the list is shared with the other tests. */
const CODES = ['QS', 'QT', 'QU'];

async function removeTestOrganisations(admin: ApiClient) {
  const { body } = await admin.get<{ organisations: { id: string; code: string }[] }>(
    ORGANISATIONS,
  );
  for (const { id, code } of body.organisations) {
    if (CODES.includes(code)) await admin.delete(`${ORGANISATIONS}/${id}`);
  }
}

test.describe('Tier 1 — F55: Starting country', () => {
  test('T1-F55-01: One pick turns the wheel on every screen, and every quorum check of the event starts there @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    test.setTimeout(120_000);
    const guard = attachZeroThirdPartyGuard(page);
    await removeTestOrganisations(adminClient);
    for (const code of CODES) {
      const created = await adminClient.post(ORGANISATIONS, {
        code,
        name: `Testland ${code}`,
        sectionCount: 1,
        hasVotingRight: true,
      });
      expect(created.status, created.rawText).toBe(201);
    }
    const event = await createEvent(adminClient);
    const wheelUrl = `${e2eEnv.baseUrl}/voting/starting-country?event=${event.id}`;
    const read = () => adminClient.get<Answer>(`/api/v1/starting-organisation/${event.id}`);
    const { organisations } = (await read()).body;
    const sessions: string[] = [];
    const createSession = async (type: 'ROLL_CALL' | 'IMMEDIATE') => {
      const { id } = await createVotingSession(adminClient, {
        name: uniqueRunId(type),
        type,
        isWeighted: false,
        eventId: event.id,
        publishedSince: pastIso(60),
      });
      sessions.push(id);
      // Not in alphabetical order, as in a file that somebody made by hand.
      const voters = [...organisations]
        .reverse()
        .map(({ code, name }) => ({ voterIdentifier: code, label: name, weight: 1 }));
      if (sessions.length === 1) {
        const added = await adminClient.post(`/api/v1/seat-lists/${event.id}/seats`, { voters });
        expect(added.status, added.rawText).toBeLessThan(300);
      }
      if (type === 'IMMEDIATE') {
        await adminClient.put(`/api/v1/voting-sessions/${id}/ballots`, {
          ballots: [{ text: 'Approve?', options: ['Yes', 'No'], majorityType: 'SIMPLE' }],
        });
      }
      await openInRoom(adminClient, id);
      return `${e2eEnv.baseUrl}/voting/${id}/manage`;
    };
    const expectedFrom = (name: string) => {
      const names = organisations.map((organisation) => organisation.name);
      const index = names.indexOf(name);
      return [...names.slice(index), ...names.slice(0, index)];
    };
    // A row also says who votes with the seat.
    const rowsFrom = (name: string) =>
      expectedFrom(name).map((organisation) => `${organisation}No voter assigned`);
    // Somebody without extra rights, with the wheel on the big screen.
    const context = await browser.newContext();

    try {
      const firstCheck = await createSession('ROLL_CALL');
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(firstCheck);
      await expect(page.getByText('No starting country was picked')).toBeVisible();

      const projector = await context.newPage();
      await loginAs(projector, PERSONAS.delegateNL.id);
      await projector.goto(wheelUrl.replace('?', '/projector?'));
      await expect(projector.getByTestId('wheel')).toBeVisible();
      await expect(projector.getByRole('button', { name: 'Pick a country' })).toHaveCount(0);

      await page.getByRole('link', { name: 'Pick a country' }).click();
      await assertWcagAA(page, 'Before the pick');
      await page.getByRole('button', { name: 'Pick a country' }).click();
      for (const screen of [page, projector]) {
        await expect(screen.getByText('Picking a country...')).toBeVisible();
      }
      const first = (await read()).body.picks[0]?.name ?? '';
      for (const screen of [page, projector]) {
        await expect(screen.getByText(first, { exact: true }).last()).toBeVisible({
          timeout: 15_000,
        });
        await expect(screen.getByText('Picked at random from')).toBeVisible();
      }
      await assertWcagAA(page, 'After the pick');

      // Back to the list where the wheel was opened from.
      await page.getByRole('main').getByRole('link', { name: 'Voting' }).click();
      const names = page.getByRole('listitem').filter({ has: page.getByRole('checkbox') });
      await expect(names).toHaveText(rowsFrom(first));

      // The next check of the same event starts there without doing anything.
      await page.goto(await createSession('ROLL_CALL'));
      await expect(names).toHaveText(rowsFrom(first));
      await expect(page.getByText(`This list starts at ${first}`)).toBeVisible();

      const show = await createSession('IMMEDIATE');
      await page.goto(show);
      await page.getByRole('switch', { name: /how each seat votes/ }).click();
      await expect(page.getByRole('tabpanel').getByRole('group').first()).toHaveAccessibleName(
        first,
      );

      // An event has one pick: a second one takes a warning, a tick and a reason, and both stay visible.
      await page.goto(wheelUrl);
      await page.getByRole('button', { name: 'Pick again' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('alert')).toContainText(`already starts with ${first}`);
      const confirm = dialog.getByRole('button', { name: 'Pick again' });
      await dialog.getByLabel('Reason').fill('The list was not complete');
      await expect(confirm).toBeDisabled();
      await dialog.getByRole('checkbox').check();
      await assertWcagAA(page, 'Before a second pick');
      await confirm.click();
      await expect(projector.getByText('The list was not complete')).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByText('2 picks for this event')).toBeVisible({ timeout: 15_000 });
      const latest = page.getByRole('listitem').filter({ hasText: 'The list was not complete' });
      await latest.getByRole('button', { name: 'Organisations in the draw' }).click();
      const draw = page.getByRole('dialog', { name: 'Organisations in the draw' });
      await expect(draw.getByRole('listitem').filter({ hasText: /^Testland QS$/ })).toBeVisible();
      guard.assertNoThirdPartyRequests();
    } finally {
      await context.close();
      for (const id of sessions) await deleteVotingSession(adminClient, id);
      await adminClient.delete(`/api/v1/events/${event.id}`);
      await removeTestOrganisations(adminClient);
    }
  });

  test('T1-F55-02: Without motion the result is there at once, and members cannot pick @m6 @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    await removeTestOrganisations(adminClient);
    await adminClient.post(ORGANISATIONS, {
      code: 'QS',
      name: 'Testland QS',
      sectionCount: 1,
      hasVotingRight: true,
    });
    const event = await createEvent(adminClient);
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    try {
      const member = await clientAs('delegateNL');
      const refused = await member.post(`/api/v1/starting-organisation/${event.id}`, {});
      expect(refused.status).toBe(403);

      const page = await context.newPage();
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/starting-country?event=${event.id}`);
      await page.getByRole('button', { name: 'Pick a country' }).click();
      await expect(page.getByText('Picked at random from')).toBeVisible({ timeout: 3_000 });
    } finally {
      await context.close();
      await adminClient.delete(`/api/v1/events/${event.id}`);
      await removeTestOrganisations(adminClient);
    }
  });
});
