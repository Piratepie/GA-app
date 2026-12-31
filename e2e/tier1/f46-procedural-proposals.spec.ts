import {
  assertWcagAA,
  createEvent,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 360, height: 740 };

test.describe('Tier 1 — F46: Procedural proposals', () => {
  test('T1-F46-01: A delegate makes one on a phone, another objects, and the chair takes it to a vote @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const event = await createEvent(adminClient);
    const agenda = `/api/v1/agenda/${event.id}`;
    const role = await adminClient.post<{ id: string }>('/api/v1/permission-roles', {
      name: `Delegates ${event.id}`,
      permissions: ['agenda.propose'],
      members: [PERSONAS.delegateNL.id, PERSONAS.delegateIT.id],
    });
    expect(role.status).toBe(201);
    const { body } = await adminClient.post<{ items: { id: string }[] }>(`${agenda}/items`, {
      title: 'Budget 2027',
    });
    await adminClient.put(agenda, { isPublished: true });
    await adminClient.put(`${agenda}/current`, { itemId: body.items[0]?.id });
    // The voters of the procedural vote come from here.
    const rollCall = await adminClient.post<{ id: string }>('/api/v1/voting-sessions', {
      name: 'Roll call of the morning',
      type: 'ROLL_CALL',
      eventId: event.id,
    });
    await adminClient.post(`/api/v1/voting-sessions/${rollCall.body.id}/voters`, {
      voters: [
        { voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: PERSONAS.delegateNL.id },
        { voterIdentifier: 'IT', label: 'ESN Italy', holderUserId: PERSONAS.delegateIT.id },
      ],
    });

    const options = { viewport: PHONE, isMobile: true, hasTouch: true };
    const contexts = await Promise.all([browser.newContext(options), browser.newContext(options)]);
    const votes = [rollCall.body.id];
    try {
      const [nl, it] = await Promise.all(contexts.map((context) => context.newPage()));
      if (!nl || !it) throw new Error('No phones');
      await Promise.all([
        loginAs(page, PERSONAS.admin.id),
        loginAs(nl, PERSONAS.delegateNL.id),
        loginAs(it, PERSONAS.delegateIT.id),
      ]);
      const url = `${e2eEnv.baseUrl}/now?event=${event.id}`;
      await Promise.all([page.goto(url), nl.goto(url), it.goto(url)]);

      // Only the chair sees a request to exclude somebody.
      await it.getByRole('button', { name: 'More actions', exact: true }).click();
      await it.getByRole('button', { name: 'Make a procedural proposal' }).click();
      await it.getByRole('radio', { name: 'Exclude a participant' }).check();
      await it.getByLabel('Who, and why?').fill('Sam, for shouting');
      await assertWcagAA(it, 'Making a procedural proposal on a phone');
      const width = await it.evaluate(() => document.documentElement.scrollWidth);
      expect(width).toBeLessThanOrEqual(PHONE.width);
      await it.getByRole('button', { name: 'Send to the chair' }).click();
      await expect(page.getByText('Sam, for shouting')).toBeVisible();

      await nl.getByRole('button', { name: 'More actions', exact: true }).click();
      await nl.getByRole('button', { name: 'Make a procedural proposal' }).click();
      await nl.getByRole('radio', { name: "Close the speakers' list" }).check();
      await nl.getByRole('button', { name: 'Send to the chair' }).click();
      await expect(nl.getByRole('button', { name: 'Withdraw' })).toBeVisible();
      await expect(nl.getByText('Sam, for shouting')).toHaveCount(0);

      // An objection can send a proposal to close the speakers' list to a public vote.
      await page
        .getByRole('region', { name: "Close the speakers' list" })
        .getByRole('button', { name: 'Take up now' })
        .click();
      await it.getByRole('button', { name: 'I object' }).click();
      await expect(page.getByText('1 objection')).toBeVisible();
      await expect(page.getByRole('button', { name: 'No objections: adopt' })).toHaveCount(0);
      await assertWcagAA(page, 'A procedural proposal for the chair');
      await assertWcagAA(it, 'A procedural proposal on a phone');

      await page.getByRole('button', { name: 'Vote in the app' }).click();
      await expect(page.getByLabel('Use the voters of')).toHaveValue(rollCall.body.id);
      await page.getByRole('button', { name: 'Create', exact: true }).click();
      await expect(page).toHaveURL(/\/voting\/[^/]+\/manage/);
      const voteId = /voting\/([^/]+)\//.exec(page.url())?.[1] ?? '';
      votes.push(voteId);
      const vote = await adminClient.get<{
        type: string;
        ballots: unknown[];
        tickets: unknown[];
      }>(`/api/v1/voting-sessions/${voteId}`);
      expect(vote.body.type).toBe('FORM_PUBLIC');
      expect(vote.body.ballots).toHaveLength(1);
      expect(vote.body.tickets).toHaveLength(2);
      await expect(nl.getByRole('link', { name: 'Go to the vote' })).toBeVisible();

      const projector = await page.context().newPage();
      await projector.goto(`${e2eEnv.baseUrl}/agenda/projector?event=${event.id}`);
      await expect(projector.getByText('Vote on a procedural proposal')).toBeVisible();
      await assertWcagAA(projector, 'A procedural proposal on the projector');

      await page.goto(url);
      await page.getByRole('button', { name: 'Adopted', exact: true }).click();
      await expect(nl.getByRole('button', { name: 'Ask for the floor' })).toBeDisabled();

      // On the big screen nobody is named, although the chair opened it.
      await page
        .getByRole('region', { name: 'Exclude a participant' })
        .getByRole('button', { name: 'Take up now' })
        .click();
      await expect(projector.getByText('Exclude a participant')).toBeVisible();
      await expect(projector.getByText('Sam, for shouting')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'No objections: adopt' })).toHaveCount(0);
      await expect(nl.getByText('Sam, for shouting')).toBeVisible();
      await expect(nl.getByText('From Ivan')).toHaveCount(0);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
      for (const id of votes) await deleteVotingSession(adminClient, id);
      for (const { id } of body.items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.delete(`/api/v1/permission-roles/${role.body.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
