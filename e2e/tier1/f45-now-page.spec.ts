import {
  type ApiClient,
  assertWcagAA,
  createEvent,
  createVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  test,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };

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

test.describe('Tier 1 — F45: "Now" page', () => {
  test('T1-F45-01: One open page follows the item, the speakers and the vote, for a voter and for somebody without a seat @m6 @ui @wcag', async ({
    adminClient,
    browser,
    page: observer,
  }) => {
    const event = await createEvent(adminClient);
    const voteId = await createLinkedVote(adminClient, event.id);
    const agendaPath = `/api/v1/agenda/${event.id}`;
    const phoneContext = await browser.newContext({ viewport: PHONE });
    let items: Agenda['items'] = [];
    try {
      for (const item of [{ title: 'Opening' }, { title: 'Budget', votingSessionId: voteId }]) {
        const added = await adminClient.post<Agenda>(`${agendaPath}/items`, item);
        items = added.body.items;
      }
      const setCurrent = (index: number | null) =>
        adminClient.put(`${agendaPath}/current`, {
          itemId: index === null ? null : items[index]?.id,
        });
      await adminClient.put(agendaPath, { isPublished: true });

      const phone = await phoneContext.newPage();
      await Promise.all([
        loginViaCasUI(phone, PERSONAS.delegateNL.id),
        loginViaCasUI(observer, PERSONAS.delegateIT.id),
      ]);

      // It is one tap away on a phone.
      await phone
        .getByRole('navigation', { name: 'Mobile bottom navigation' })
        .getByRole('link', { name: 'Now' })
        .click();
      await expect(phone).toHaveURL(/\/now$/);
      await expect(phone.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();

      // From here on nobody touches the address or reloads.
      for (const screen of [phone, observer]) {
        await screen.goto(`${e2eEnv.baseUrl}/now?event=${event.id}`);
        await expect(
          screen.getByRole('heading', { name: 'No item is being discussed now' }),
        ).toBeVisible();
        await expect(screen.getByText('Next: Opening')).toBeVisible();
      }
      await setCurrent(0);
      await expect(phone.getByRole('heading', { name: 'Opening' })).toBeVisible();
      await phone.getByRole('button', { name: 'Ask for the floor' }).click();
      await phone.getByRole('radio', { name: 'Make a comment' }).check();
      await phone.getByLabel('What do you want to speak about?').fill('The opening');
      await phone.getByRole('button', { name: 'Join the list' }).click();
      await expect(phone.getByText('You are number 1')).toBeVisible();
      await expect(observer.getByText('1 request to speak')).toBeVisible();
      // With a vote or without, the rest is one tap away and stays open.
      await phone.getByText("Speakers' list", { exact: true }).click();
      const { body } = await adminClient.get<{ waiting: { id: string }[] }>(
        `/api/v1/agenda?eventId=${event.id}`,
      );
      await adminClient.post(`${agendaPath}/speakers/${body.waiting[0]?.id}/call`);
      await expect(phone.getByText('You have the floor.')).toBeVisible();
      await expect(observer.getByText('You have the floor.')).toHaveCount(0);

      await setCurrent(1);
      await expect(phone.getByRole('heading', { name: 'Budget', exact: true })).toBeVisible();
      await phone.getByText('Vote on the budget').click();
      await expect(phone.getByText('Voting has not started')).toBeVisible();

      // Somebody is writing a request when the vote opens.
      await observer.getByRole('button', { name: 'Ask for the floor' }).click();
      const subject = observer.getByLabel('What do you want to speak about?');
      await subject.fill('Half a question');

      const start = await adminClient.post(`/api/v1/voting-sessions/${voteId}/start`, {
        endsAt: futureIso(30),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      expect(start.status).toBe(200);
      const observerVote = observer.getByRole('region', { name: 'Vote on the budget' });
      await expect(observer.getByText('Open for voting')).toBeVisible({ timeout: 5_000 });
      await expect(subject).toHaveValue('Half a question');
      await observer.getByRole('button', { name: 'Cancel' }).click();
      await expect(observerVote.getByText('Open for voting')).toBeVisible();
      await expect(observer.getByRole('radio')).toHaveCount(0);
      // The vote takes the place of the speaker, so it is the first thing people see.
      const phoneVote = phone.getByRole('region', { name: 'Vote on the budget' });
      await expect(phoneVote.getByRole('radio', { name: 'In favour' })).toBeInViewport();

      // Something else happens in the room while somebody is choosing: the choice stays.
      await phone.getByRole('radio', { name: 'In favour' }).check();
      await adminClient.post(`${agendaPath}/speakers`, { type: 'SPEAK', name: 'Guest speaker' });
      await expect(phone.getByText('Guest speaker')).toBeVisible();
      await expect(phone.getByRole('radio', { name: 'In favour' })).toBeChecked();
      await assertWcagAA(phone, 'Now page with an open vote on a phone');
      await assertWcagAA(observer, 'Now page on a laptop');

      await phone.getByRole('button', { name: 'Submit vote' }).click();
      await phone.getByRole('dialog').getByRole('button', { name: 'Confirm vote' }).click();
      await expect(phone.getByRole('status').filter({ hasText: 'recorded' })).toBeVisible();

      await adminClient.post(`/api/v1/voting-sessions/${voteId}/stop`);
      await expect(observerVote.getByText('Open for voting')).toHaveCount(0);
      await adminClient.post(`/api/v1/voting-sessions/${voteId}/publish-results`);
      for (const screen of [phone, observer]) {
        await expect(screen.getByText(/In favour/).first()).toBeVisible();
        await expect(screen.getByRole('heading', { name: 'Results' })).toBeVisible();
      }

      // The result keeps its place, and whoever gets the floor meanwhile still sees that.
      const { body: list } = await phone.request
        .post(`${e2eEnv.baseUrl}${agendaPath}/speakers`, {
          data: { type: 'RESPONSE' },
          headers: { Origin: e2eEnv.baseUrl },
        })
        .then(async (response) => ({ body: (await response.json()) as typeof body }));
      await adminClient.post(`${agendaPath}/speakers/${list.waiting[0]?.id}/call`);
      await expect(
        phone.locator('[aria-live]').getByText('You have the floor.').first(),
      ).toBeVisible();

      await setCurrent(null);
      await expect(phone.getByRole('button', { name: 'Ask for the floor' })).toHaveCount(0);
      await expect(phone.getByRole('heading', { name: 'Vote on the budget' })).toHaveCount(0);
    } finally {
      await phoneContext.close();
      for (const { id } of items) await adminClient.delete(`/api/v1/agenda/items/${id}`);
      await adminClient.post(`/api/v1/voting-sessions/${voteId}/archive`);
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });
});
