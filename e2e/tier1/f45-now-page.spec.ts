import {
  type ApiClient,
  assertWcagAA,
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 320, height: 568 };

interface Agenda {
  items: { id: string; title: string }[];
}

async function createLinkedVote(admin: ApiClient, eventId: string): Promise<string> {
  const { id } = await createVotingSession(admin, {
    name: 'Vote on the budget',
    type: 'FORM_SECRET',
    eventId,
    publishedSince: new Date().toISOString(),
  });
  await admin.put(`/api/v1/voting-sessions/${id}/ballots`, {
    ballots: [
      { text: 'Approve the budget?', majorityType: 'SIMPLE', options: ['In favour', 'Against'] },
    ],
  });
  await admin.post(`/api/v1/voting-sessions/${id}/voters`, {
    voters: [
      { voterIdentifier: 'NL', label: 'ESN Netherlands', holderUserId: PERSONAS.delegateNL.id },
    ],
  });
  return id;
}

/** An open vote cannot be archived, and would stay on Home for the tests after this one. */
async function endVote(admin: ApiClient, id: string): Promise<void> {
  await admin.post(`/api/v1/voting-sessions/${id}/stop`);
  expect((await admin.post(`/api/v1/voting-sessions/${id}/archive`)).status).toBe(200);
}

test.describe('Tier 1 — F45: Now and the projector', () => {
  test('T1-F45-02: The projector shows the open vote and how many voted, but not who @m6 @ui @wcag', async ({
    adminClient,
    clientAs,
    browser,
    page: projector,
  }) => {
    const event = await createEvent(adminClient);
    const voteId = await createLinkedVote(adminClient, event.id);
    const agendaPath = `/api/v1/agenda/${event.id}`;
    const delegateContext = await browser.newContext();
    let itemId: string | undefined;
    let nextId: string | undefined;
    try {
      const { body } = await adminClient.post<Agenda>(`${agendaPath}/items`, {
        title: 'Budget',
        votingSessionId: voteId,
      });
      itemId = body.items[0]?.id;
      await adminClient.put(`${agendaPath}/current`, { itemId });
      await adminClient.put(agendaPath, { isPublished: true });

      const ofDelegate = await delegateContext.newPage();
      await Promise.all([
        loginViaCasUI(projector, PERSONAS.admin.id),
        loginViaCasUI(ofDelegate, PERSONAS.delegateIT.id),
      ]);
      for (const screen of [projector, ofDelegate]) {
        await screen.goto(`${e2eEnv.baseUrl}/agenda/projector?event=${event.id}`);
        await expect(screen.getByRole('heading', { name: '1. Budget' })).toBeVisible();
        await expect(screen.getByRole('region', { name: 'Vote on the budget' })).toHaveCount(0);
      }

      await adminClient.post(`/api/v1/voting-sessions/${voteId}/start`, {
        endsAt: futureIso(10),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      const vote = projector.getByRole('region', { name: 'Vote on the budget' });
      await expect(vote.getByText('Voting is open')).toBeVisible();
      await expect(vote.getByText(/^\d:\d\d$/)).toBeVisible();
      await expect(vote.getByText('0 of 1 voted')).toBeVisible();
      await assertWcagAA(projector, 'An open vote on the projector');

      const delegate = await clientAs('delegateNL');
      const { body: session } = await delegate.get<{
        ballots: { id: string; options: { id: string }[] }[];
        tickets: { id: string }[];
      }>(`/api/v1/voting-sessions/${voteId}`);
      const ballot = session.ballots[0];
      const cast = await delegate.post(`/api/v1/voting-sessions/${voteId}/vote`, {
        ticketId: session.tickets[0]?.id,
        idempotencyKey: `projector-${voteId}`,
        choices: [{ ballotId: ballot?.id, optionId: ballot?.options[0]?.id }],
      });
      expect(cast.status).toBeLessThan(300);
      await expect(vote.getByText('1 of 1 voted')).toBeVisible();
      await expect(projector.getByText('ESN Netherlands')).toHaveCount(0);

      // Somebody who does not run the vote cannot count, so sees no number instead of a wrong one.
      const plain = ofDelegate.getByRole('region', { name: 'Vote on the budget' });
      await expect(plain.getByText('Voting is open')).toBeVisible();
      await expect(plain.getByText(/voted$/)).toHaveCount(0);

      // The vote stays open during another item
      const { body: withNext } = await adminClient.post<Agenda>(`${agendaPath}/items`, {
        title: 'Questions',
      });
      nextId = withNext.items.find((item) => item.id !== itemId)?.id;
      await adminClient.put(`${agendaPath}/current`, { itemId: nextId });
      await expect(projector.getByRole('heading', { name: '2. Questions' })).toBeVisible();
      await expect(vote).toBeVisible();
      await adminClient.put(`${agendaPath}/current`, { itemId });

      await adminClient.post(`/api/v1/voting-sessions/${voteId}/stop`);
      for (const region of [vote, plain]) await expect(region.getByText('Closed')).toBeVisible();
    } finally {
      await delegateContext.close();
      for (const id of [nextId, itemId]) {
        if (id) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      }
      await endVote(adminClient, voteId);
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });

  test('T1-F45-03: The chair follows, extends and stops the vote on the page of the vote @m6 @ui @wcag', async ({
    adminClient,
    page: chair,
  }) => {
    const event = await createEvent(adminClient);
    const voteId = await createLinkedVote(adminClient, event.id);
    const agendaPath = `/api/v1/agenda/${event.id}`;
    let itemId: string | undefined;
    try {
      const { body } = await adminClient.post<Agenda>(`${agendaPath}/items`, {
        title: 'Budget',
        votingSessionId: voteId,
      });
      itemId = body.items[0]?.id;
      await adminClient.put(`${agendaPath}/current`, { itemId });
      await adminClient.put(agendaPath, { isPublished: true });
      await adminClient.post(`/api/v1/voting-sessions/${voteId}/start`, {
        endsAt: futureIso(10),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      const endsAt = async () =>
        (await adminClient.get<{ endsAt: string }>(`/api/v1/voting-sessions/${voteId}`)).body
          .endsAt;
      const before = Date.parse(await endsAt());

      await chair.setViewportSize(PHONE);
      await loginViaCasUI(chair, PERSONAS.admin.id);
      await chair.goto(`${e2eEnv.baseUrl}/voting/${voteId}/manage`);
      const vote = chair.getByRole('main');
      await expect(vote.getByText('0 of 1 voted')).toBeVisible();
      await assertWcagAA(chair, 'The chair during a vote on a phone');

      await vote.getByRole('button', { name: '+5 min' }).click();
      await expect.poll(async () => Date.parse(await endsAt()) - before).toBe(5 * 60_000);

      await vote.getByRole('button', { name: 'Stop voting' }).click();
      const dialog = chair.getByRole('dialog');
      await dialog.getByRole('button', { name: 'Stop voting' }).click();
      await expect(vote.getByText('Closed', { exact: true })).toBeVisible();
      await expect(vote.getByRole('button', { name: 'Stop voting' })).toHaveCount(0);
    } finally {
      if (itemId) await adminClient.delete(`/api/v1/agenda/items/${itemId}`);
      await endVote(adminClient, voteId);
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });

  test('T1-F45-05: Now shows where the programme is, and below it the real page of the topic, then of the vote @m6 @ui @wcag', async ({
    adminClient,
    clientAs,
    browser,
    page: admin,
  }) => {
    const event = await createEvent(adminClient);
    const category = await createCategory(adminClient);
    const voteId = await createLinkedVote(adminClient, event.id);
    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: 'Budget questions',
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    });
    const agendaPath = `/api/v1/agenda/${event.id}`;
    const voterContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const guestContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    let items: Agenda['items'] = [];
    try {
      await adminClient.post(`/api/v1/topics/${topic.id}/open`);
      for (const item of [
        {
          title: 'Opening',
          startsAt: new Date(Date.now() - 60 * 60_000).toISOString(),
          minutes: 30,
        },
        { title: 'Budget', topicId: topic.id, votingSessionId: voteId, minutes: 30 },
        ...Array.from({ length: 5 }, (_, index) => ({
          title: `Later item ${index + 1}`,
          minutes: 10,
        })),
      ]) {
        items = (await adminClient.post<Agenda>(`${agendaPath}/items`, item)).body.items;
      }
      const delegate = await clientAs('delegateNL');
      const posted = await delegate.post(`/api/v1/topics/${topic.id}/posts`, {
        kind: 'QUESTION',
        summary: 'Who pays for the trains?',
      });
      expect(posted.status).toBe(201);
      for (const { id } of items.slice(0, 2)) {
        await adminClient.put(`${agendaPath}/current`, { itemId: id });
      }
      await adminClient.put(agendaPath, { isPublished: true });

      const [voter, guest] = await Promise.all([voterContext.newPage(), guestContext.newPage()]);
      await Promise.all([
        loginViaCasUI(voter, PERSONAS.delegateNL.id),
        loginViaCasUI(guest, PERSONAS.delegateIT.id),
        loginViaCasUI(admin, PERSONAS.admin.id),
      ]);
      for (const screen of [voter, guest, admin]) {
        await screen.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`);
        const main = screen.getByRole('main');
        await expect(
          main.getByRole('heading', { name: 'Budget questions', level: 1 }),
        ).toBeVisible();
        await expect(main.getByText('Who pays for the trains?')).toBeVisible();
        await expect(main.getByRole('button', { name: 'Ask a question' })).toBeVisible();
        await expect(main.getByText('+30 min', { exact: true })).toBeVisible();
        const programme = main.getByRole('region', { name: 'Programme' });
        await expect(programme.locator('[aria-current="step"]')).toContainText(/Budget.*since/);
        await expect(programme.getByText('Later item 1')).toBeVisible();
        await assertWcagAA(screen, 'A topic on Now');
      }
      // The item before and the next three, and on a phone only the next one.
      const steps = (screen: typeof guest) =>
        screen.getByRole('region', { name: 'Programme' }).getByRole('listitem');
      await expect(steps(guest)).toHaveCount(5);
      await expect(steps(guest).first()).toContainText('Opening');
      await expect(steps(guest).last()).toContainText(/Later item 3.*about/);
      await expect(steps(voter)).toHaveCount(2);

      // Nobody leads the assembly from here: closing the topic is on its own page.
      const manageTopic = admin.getByRole('button', { name: 'More actions: Manage topic' });
      const discuss = admin.getByRole('button', { name: 'Discuss now' });
      await expect(manageTopic).toHaveCount(0);
      await expect(discuss).toHaveCount(0);
      // Only who runs the topic has the way to it, and only the author can do more with a question.
      await expect(admin.getByRole('link', { name: 'Manage topic' })).toBeVisible();
      await expect(guest.getByRole('link', { name: 'Manage topic' })).toHaveCount(0);
      const menu = { name: 'More actions: Who pays for the trains?' };
      await expect(voter.getByRole('button', menu)).toBeVisible();
      for (const screen of [guest, admin]) {
        await expect(screen.getByRole('button', menu)).toHaveCount(0);
      }

      // The vote opens, and its page takes the place of the topic.
      await adminClient.post(`/api/v1/voting-sessions/${voteId}/start`, {
        endsAt: futureIso(30),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      for (const screen of [voter, guest, admin]) {
        await expect(
          screen.getByRole('heading', { name: 'Vote on the budget', level: 1 }),
        ).toBeVisible();
        await expect(screen.getByRole('button', { name: 'Ask a question' })).toHaveCount(0);
        await expect(
          screen.getByRole('main').getByRole('link', { name: 'Manage', exact: true }),
        ).toHaveCount(0);
      }
      await expect(guest.getByRole('radio')).toHaveCount(0);
      await assertWcagAA(voter, 'A vote on Now');
      await voter.getByRole('radio', { name: 'In favour' }).check();
      await voter.getByRole('button', { name: 'Submit vote' }).click();
      await voter.getByRole('dialog').getByRole('button', { name: 'Confirm vote' }).click();
      await expect(voter.getByRole('status').filter({ hasText: 'recorded' })).toBeVisible();

      await admin.goto(`${e2eEnv.baseUrl}/topics/${topic.id}`);
      await expect(manageTopic).toBeVisible();
      await expect(discuss).toBeVisible();
      await admin.goto(`${e2eEnv.baseUrl}/voting/${voteId}`);
      await expect(admin.getByRole('link', { name: 'Manage', exact: true })).toBeVisible();

      // It follows by itself.
      await adminClient.put(`${agendaPath}/current`, { itemId: items[2]?.id });
      await expect(voter.getByRole('heading', { name: 'Later item 1', level: 1 })).toBeVisible();
      await expect(voter.getByRole('link', { name: 'Vote on the budget' })).toBeVisible();
    } finally {
      await voterContext.close();
      await guestContext.close();
      for (const { id } of items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await endVote(adminClient, voteId);
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });
});
