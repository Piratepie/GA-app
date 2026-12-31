import {
  assertWcagAA,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  pastIso,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F35: Quorum', () => {
  test('T1-F35-01: The chair sees the quorum from the roll call and is warned before starting without it @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const event = await createEvent(adminClient);
    const common = { isWeighted: true, publishedSince: pastIso(60), eventId: event.id };
    const rollCall = await createVotingSession(adminClient, {
      ...common,
      name: uniqueRunId('Saturday roll call'),
      type: 'ROLL_CALL',
    });
    const vote = await createVotingSession(adminClient, {
      ...common,
      name: uniqueRunId('Budget'),
      type: 'FORM_SECRET',
    });
    try {
      const voters = [
        { voterIdentifier: 'NL', label: 'ESN Netherlands', weight: 60 },
        { voterIdentifier: 'IT', label: 'ESN Italy', weight: 40 },
      ];
      const added = await adminClient.post(`/api/v1/seat-lists/${event.id}/seats`, { voters });
      expect(added.status, added.rawText).toBeLessThan(300);
      await adminClient.put(`/api/v1/voting-sessions/${vote.id}/ballots`, {
        ballots: [{ text: 'Approve?', options: ['Yes', 'No'], majorityType: 'SIMPLE' }],
      });

      await loginAs(page, PERSONAS.admin.id);
      const voteUrl = `${e2eEnv.baseUrl}/voting/${vote.id}/manage`;
      await adminClient.put(`/api/v1/voting-sessions/${vote.id}`, { eventId: null });
      await page.goto(voteUrl);
      await expect(
        page.getByText('Without an event, the app cannot check the quorum'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Open voting' }).click();
      await expect(page.getByText('The app could not check the quorum')).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await adminClient.put(`/api/v1/voting-sessions/${vote.id}`, { eventId: event.id });
      await page.goto(voteUrl);
      await expect(page.getByText('the quorum is not known')).toBeVisible();

      await page.goto(`${e2eEnv.baseUrl}/voting/${rollCall.id}/manage`);
      await page.getByRole('button', { name: 'Open the roll call' }).click();
      await page.getByRole('checkbox', { name: 'ESN Italy' }).click();
      await expect(page.getByText('40 of 100 votes are present (40%).')).toBeVisible();
      // Only who is still missing, to call them out.
      await page.getByRole('button', { name: 'Not here' }).click();
      await expect(page.getByRole('checkbox', { name: 'ESN Italy' })).toHaveCount(0);
      await expect(page.getByRole('checkbox', { checked: false }).first()).toBeVisible();

      await page.goto(voteUrl);
      await expect(page.getByText('Quorum not reached')).toBeVisible();
      await expect(page.getByText(`Counted from the roll call "${rollCall.name}".`)).toBeVisible();
      await assertWcagAA(page, 'Starting a vote without a quorum');
      await page.getByRole('button', { name: 'Open voting' }).click();
      await expect(page.getByText('Open voting anyway?')).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).click();

      const seats = await adminClient.get<{ tickets: { id: string; label: string }[] }>(
        `/api/v1/voting-sessions/${rollCall.id}`,
      );
      const nl = seats.body.tickets.find((seat) => seat.label === 'ESN Netherlands');
      await adminClient.put(`/api/v1/voting-sessions/${rollCall.id}/tickets/${nl?.id}/presence`, {
        present: true,
      });
      // The open screen follows by itself.
      await expect(page.getByText('Quorum reached')).toBeVisible({ timeout: 40_000 });
      await page.getByRole('button', { name: 'Open voting' }).click();
      await expect(page.getByText('Open voting anyway?')).toHaveCount(0);
      await page.getByRole('dialog').getByRole('button', { name: 'Open voting' }).click();
      await expect(page.getByText('Open', { exact: true })).toBeVisible();

      await adminClient.post(`/api/v1/voting-sessions/${vote.id}/stop`);
      await expect(page.getByText('100 of 100 votes are present (100%).')).toBeVisible();
    } finally {
      await deleteVotingSession(adminClient, vote.id);
      await deleteVotingSession(adminClient, rollCall.id);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
