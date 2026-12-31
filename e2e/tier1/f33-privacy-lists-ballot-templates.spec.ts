import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertWcagAA,
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  loginAs,
  loginViaCasUI,
  openInRoom,
  PERSONAS,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe('Tier 1 — F33: Personal data, list filters and ballot templates', () => {
  test('T1-F33-01: Admin removes the data of a member; their seat stays without a holder @m6 @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('leaver').toLowerCase();
    const session = await createVotingSession(adminClient, {
      name: `Leaver ${runId}`,
      type: 'FORM_SECRET',
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      const voters = [{ voterIdentifier: 'S1', label: 'Seat 1', holderUserId: runId }];
      const added = await adminClient.post(`/api/v1/seat-lists/${session.id}/seats`, {
        voters,
      });
      expect(added.status).toBe(201);

      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=privacy`);
      await page.getByRole('tab', { name: 'Member data' }).click();
      await page.getByLabel(/find a member/i).fill(runId);
      await page.getByRole('button', { name: new RegExp(runId) }).click();
      await assertWcagAA(page, 'Privacy settings');
      await page.getByRole('button', { name: 'Remove data' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Remove data' }).click();
      await expect(page.getByText(`The data of ${runId} is removed.`)).toBeVisible();

      const after = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(JSON.stringify(after.body.tickets)).not.toContain(runId);
      expect(after.body.tickets).toHaveLength(1);
    } finally {
      await context.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F33-02: Admin sets how long personal data is kept, after a warning @m6 @ui', async ({
    adminClient,
    browser,
  }) => {
    await withConfigBackup(adminClient, async () => {
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        await loginAs(page, PERSONAS.admin.id);
        await page.goto(`${e2eEnv.baseUrl}/configurations?tab=privacy`);
        const period = page.getByLabel('Personal data', { exact: true });
        await expect(period).toHaveText('12 months');
        await expect(page.getByLabel('IP addresses and browsers of voters')).toHaveText('3 months');
        await period.click();
        await page.getByRole('option', { name: '36 months' }).click();
        await page.getByRole('button', { name: 'Save changes' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toContainText('cannot be brought back');
        await dialog.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByText('Settings saved.')).toBeVisible();
        await page.reload();
        await expect(period).toHaveText('36 months');
      } finally {
        await context.close();
      }
    });
  });

  test('T1-F33-03: List filters survive opening an item and going back @m6 @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('filter');
    const category = await createCategory(adminClient, `Cat ${runId}`);
    const event = await createEvent(adminClient, `Event ${runId}`);
    const topic = await createTopic(adminClient, {
      type: 'LIVE',
      name: `Topic ${runId}`,
      categoryId: category.id,
      eventId: event.id,
    });
    const session = await createVotingSession(adminClient, {
      name: `Vote ${runId}`,
      type: 'FORM_SECRET',
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/search`);
      await page.getByLabel('Search').fill(runId);
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
      const filters = page.getByRole('dialog', { name: 'Filters' });
      await filters.getByLabel('Type').selectOption('LIVE');
      await filters.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`search=${runId}`));
      await page.getByRole('link', { name: `Topic ${runId}` }).click();
      await expect(page.getByRole('heading', { name: `Topic ${runId}` })).toBeVisible();
      await page.goBack();
      await expect(page.getByLabel('Search')).toHaveValue(runId);
      await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeVisible();
      await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);

      await page.goto(`${e2eEnv.baseUrl}/voting/search`);
      await page.getByLabel('Search').fill(runId.toUpperCase());
      const voteResults = page.getByRole('main').getByRole('listitem');
      await expect(voteResults.getByRole('heading')).toHaveText([`Vote ${runId}`]);
      await page.getByLabel('Search').fill('no such vote');
      await expect(page.getByText('No items found.')).toBeVisible();
    } finally {
      await context.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F33-04: The election template keeps "None of the above" last @m6 @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('tmpl');
    const session = await createVotingSession(adminClient, {
      name: `Template ${runId}`,
      type: 'FORM_SECRET',
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}/manage?tab=questions`);
      await page.getByRole('button', { name: 'Add question' }).click();
      await page.getByLabel('Question', { exact: true }).fill(`President ${runId}`);
      await page.getByRole('button', { name: 'Election' }).click();
      await page.getByRole('button', { name: 'Add option' }).click();
      for (const [index, name] of ['Ada', 'Grace', 'Joan'].entries()) {
        await page.getByLabel(`Option ${index + 1}`, { exact: true }).fill(name);
      }
      await page.getByRole('button', { name: 'Save question' }).click();
      await expect(page.getByText('Questions saved.')).toBeVisible();
      const saved = await adminClient.get<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
      );
      expect(saved.body.ballots?.[0]?.options.map((option) => option.label)).toEqual([
        'Ada',
        'Grace',
        'Joan',
        'None of the above',
      ]);
    } finally {
      await context.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F33-05: No label in the phone navigation is cut off @m6 @ui', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const page = await context.newPage();
    try {
      await loginViaCasUI(page, PERSONAS.admin.id);
      const labels = page
        .getByRole('navigation', { name: 'Mobile bottom navigation' })
        .locator('span:visible');
      // An icon and a name for three destinations and for More
      await expect(labels).toHaveCount(8);
      const cutOff = await labels.evaluateAll((spans) =>
        spans.filter((span) => span.scrollWidth > span.clientWidth).map((span) => span.textContent),
      );
      expect(cutOff).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('T1-F33-06: On a phone filters open separately and show how many are on @m6 @ui', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/search`);
      await expect(page.getByLabel('Search')).toBeVisible();
      await expect(page.getByLabel('Type')).toBeHidden();
      await page.getByRole('button', { name: 'Filters' }).click();
      const filters = page.getByRole('dialog', { name: 'Filters' });
      await filters.getByLabel('Type').selectOption('LIVE');
      await assertWcagAA(page, 'Topic filters on a phone');
      await page.keyboard.press('Escape');
      await expect(filters).toBeHidden();
      await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeFocused();
    } finally {
      await context.close();
    }
  });

  test('T1-F33-07: An unsaved count survives another tab and warns before leaving @m6 @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('unsaved');
    const session = await createVotingSession(adminClient, {
      name: `Unsaved ${runId}`,
      type: 'IMMEDIATE',
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      const ballots = [
        {
          text: 'Agenda?',
          majorityType: 'SIMPLE',
          options: ['Approve', 'Reject'],
        },
      ];
      const saved = await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
        ballots,
      });
      expect(saved.status).toBe(200);
      await adminClient.post(`/api/v1/seat-lists/${session.id}/seats`, {
        voters: [{ voterIdentifier: 'NL', label: 'ESN Netherlands' }],
      });
      await openInRoom(adminClient, session.id);
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting`);
      await page
        .getByRole('main')
        .getByRole('link', { name: `Unsaved ${runId}` })
        .click();
      await expect(page.getByRole('heading', { name: `Unsaved ${runId}` })).toBeVisible();
      const approve = page.getByLabel('Approve');
      await approve.fill('12');
      await page.getByRole('tab', { name: 'Voters' }).click();
      await page.getByRole('tab', { name: 'In progress' }).click();
      await expect(approve).toHaveValue('12');

      const topics = page.getByRole('navigation').getByRole('link', { name: 'Topics' }).first();
      page.once('dialog', (dialog) => void dialog.dismiss());
      await topics.click();
      await expect(approve).toHaveValue('12');
      page.once('dialog', (dialog) => void dialog.dismiss());
      await page.evaluate(() => window.history.back());
      await expect(page).toHaveURL(/\/manage$/);
      await expect(approve).toHaveValue('12');
      page.once('dialog', (dialog) => void dialog.accept());
      await topics.click();
      await expect(page).toHaveURL(/\/topics$/);
    } finally {
      await context.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });
});
