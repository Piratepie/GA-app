import type { VotingSessionDto } from '../fixtures/index.js';
import {
  chooseInRow,
  createEvent,
  createPngBuffer,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  loginViaCasUI,
  PERSONAS,
  parseImageDimensions,
  pastIso,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F29: Dashboard (Communications, Deadlines, Useful Links & Pending Votes)', () => {
  test('T1-F29-01: Communications CRUD, inline sharp 600x600 thumbnail, and archive by year @m5', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('comm1');
    const dashClient = await clientAs('dashboardMgr');
    const evt = await createEvent(adminClient, `CommEvt ${runId}`);
    const year = new Date().getUTCFullYear();

    const img = await dashClient.uploadMultipart<{ id: string; thumbnailUrl: string }>(
      '/api/v1/media/images',
      {
        file: { name: 'comm.png', mimeType: 'image/png', buffer: createPngBuffer(1200, 900) },
      },
    );
    expect(img.status).toBe(201);
    const thumb = await anonClient.downloadBinary(img.body.thumbnailUrl);
    expect(thumb.status).toBe(200);
    const dims = parseImageDimensions(thumb.buffer);
    expect(dims.width).toBeLessThanOrEqual(600);
    expect(dims.height).toBeLessThanOrEqual(600);

    const comm = await dashClient.post<{ id: string }>('/api/v1/communications', {
      name: `News ${runId}`,
      brief: `Brief ${runId}`,
      content: '<p>Full communication body</p>',
      date: new Date().toISOString(),
      imageMediaId: img.body.id,
      eventId: evt.id,
    });
    expect(comm.status).toBe(201);

    try {
      expect((await dashClient.post(`/api/v1/communications/${comm.body.id}/archive`)).status).toBe(
        200,
      );
      const active = await dashClient.get<{ communications: Array<{ id: string }> }>(
        '/api/v1/communications',
      );
      expect(active.body.communications.some((c) => c.id === comm.body.id)).toBe(false);

      const byYear = await dashClient.get<{ communications: Array<{ id: string }> }>(
        `/api/v1/communications?year=${year}`,
      );
      expect(byYear.body.communications.some((c) => c.id === comm.body.id)).toBe(true);
    } finally {
      await dashClient.delete(`/api/v1/communications/${comm.body.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F29-02: Scheduled Communication email (notify-new-communication) via pg-boss respects opt-out (Bug #17) @m5 @mailpit @bug-fix', async ({
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('commmail');
    const dashClient = await clientAs('dashboardMgr');
    const nlClient = await clientAs('delegateNL');
    const itClient = await clientAs('delegateIT');

    // delegateIT opts out of email notifications
    expect(
      (await itClient.put('/api/v1/users/me/preferences', { emailNotificationsEnabled: false }))
        .status,
    ).toBe(200);
    expect(
      (await nlClient.put('/api/v1/users/me/preferences', { emailNotificationsEnabled: true }))
        .status,
    ).toBe(200);

    const since = new Date();
    const comm = await dashClient.post<{ id: string }>('/api/v1/communications', {
      name: `Alert ${runId}`,
      brief: `Urgent brief ${runId}`,
      content: '<p>Details</p>',
      date: new Date().toISOString(),
      notifyScheduledAt: new Date(Date.now() + 2_000).toISOString(),
    });
    expect(comm.status).toBe(201);

    try {
      const email = await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Alert ${runId}`,
        receivedAfter: since,
        timeoutMs: 20_000,
      });
      expect(email.HTML).toContain(`Urgent brief ${runId}`);

      await mailpit.assertNoEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `Alert ${runId}`,
        receivedAfter: since,
        waitMs: 1_500,
      });
    } finally {
      await itClient.put('/api/v1/users/me/preferences', { emailNotificationsEnabled: true });
      await dashClient.delete(`/api/v1/communications/${comm.body.id}`);
    }
  });

  test('T1-F29-03: Deadlines in the calendar, by period, and editing a PAST deadline succeeds (Bug #8) @m5 @bug-fix', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('dead1');
    const dashClient = await clientAs('dashboardMgr');

    const dFuture = await dashClient.post<{ id: string }>('/api/v1/calendar', {
      name: `Future ${runId}`,
      startsAt: futureIso(5 * 24 * 60),
      target: 'NRs',
      action: 'Submit motions',
      actionColor: 'ESNorange',
    });
    expect(dFuture.status).toBe(201);

    const dPast = await dashClient.post<{ id: string }>('/api/v1/calendar', {
      name: `Past ${runId}`,
      startsAt: pastIso(2 * 86_400),
      target: 'NRs',
      action: 'Original',
      actionColor: 'ESNcyan',
    });
    expect(dPast.status).toBe(201);

    try {
      // Bug #8 fix: editing a past deadline MUST return 200 OK
      const editPast = await dashClient.put<{ name: string; target: string }>(
        `/api/v1/calendar/${dPast.body.id}`,
        {
          name: `Updated Past ${runId}`,
          startsAt: pastIso(2 * 86_400),
          target: 'All sections',
          action: 'Updated',
          actionColor: 'ESNgreen',
        },
      );
      expect(editPast.status).toBe(200);
      expect(editPast.body.name).toBe(`Updated Past ${runId}`);
      expect(editPast.body.target).toBe('All sections');

      const idsBetween = async (from: string, to: string) => {
        const query = new URLSearchParams({ from, to });
        const { body } = await dashClient.get<{ items: { id: string }[] }>(
          `/api/v1/calendar?${query}`,
        );
        return body.items.map((item) => item.id);
      };
      const now = new Date().toISOString();
      const upcoming = await idsBetween(now, futureIso(10 * 24 * 60));
      expect(upcoming).toContain(dFuture.body.id);
      expect(upcoming).not.toContain(dPast.body.id);
      expect(await idsBetween(pastIso(3 * 86_400), now)).toContain(dPast.body.id);
    } finally {
      await dashClient.delete(`/api/v1/calendar/${dFuture.body.id}`);
      await dashClient.delete(`/api/v1/calendar/${dPast.body.id}`);
    }
  });

  test('T1-F29-04: Scheduled Deadline reminder email (notify-upcoming-deadline) via pg-boss & Mailpit (Bug #17) @m5 @mailpit @bug-fix', async ({
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('deadmail');
    const dashClient = await clientAs('dashboardMgr');
    const since = new Date();

    const dead = await dashClient.post<{ id: string }>('/api/v1/calendar', {
      name: `Reminder ${runId}`,
      startsAt: futureIso(24 * 60),
      target: 'Delegates',
      action: 'Register',
      actionColor: 'ESNcyan',
      notifyScheduledAt: new Date(Date.now() + 2_000).toISOString(),
    });
    expect(dead.status).toBe(201);

    try {
      const email = await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Reminder ${runId}`,
        receivedAfter: since,
        timeoutMs: 20_000,
      });
      expect(email.HTML).toContain('Delegates');
    } finally {
      await dashClient.delete(`/api/v1/calendar/${dead.body.id}`);
    }
  });

  test('T1-F29-05: Useful Links CRUD and atomic swap-sort reordering @m5', async ({ clientAs }) => {
    const runId = uniqueRunId('link');
    const dashClient = await clientAs('dashboardMgr');

    const l1 = await dashClient.post<{ id: string }>('/api/v1/useful-links', {
      name: `L1 ${runId}`,
      url: 'https://esn.org/1',
    });
    const l2 = await dashClient.post<{ id: string }>('/api/v1/useful-links', {
      name: `L2 ${runId}`,
      url: 'https://esn.org/2',
    });
    const l3 = await dashClient.post<{ id: string }>('/api/v1/useful-links', {
      name: `L3 ${runId}`,
      url: 'https://esn.org/3',
    });

    try {
      expect(l1.status).toBe(201);
      expect(l2.status).toBe(201);
      expect(l3.status).toBe(201);

      const swap = await dashClient.post(`/api/v1/useful-links/${l3.body.id}/swap-sort`, {
        otherLinkId: l2.body.id,
      });
      expect(swap.status).toBe(200);

      const list = await dashClient.get<{ links: Array<{ id: string }> }>('/api/v1/useful-links');
      const ids = list.body.links
        .map((x) => x.id)
        .filter((id) => [l1.body.id, l2.body.id, l3.body.id].includes(id));
      expect(ids).toEqual([l1.body.id, l3.body.id, l2.body.id]);
    } finally {
      await dashClient.delete(`/api/v1/useful-links/${l1.body.id}`);
      await dashClient.delete(`/api/v1/useful-links/${l2.body.id}`);
      await dashClient.delete(`/api/v1/useful-links/${l3.body.id}`);
    }
  });

  test('T1-F29-06: Pending Votes Banner updates live via SSE on session start and decrements as seats vote @m5 @sse @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('banner');
    const nlClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `BannerVote ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });
    await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
      ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
    });
    await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
      voters: [
        {
          voterIdentifier: `B1-${runId}`,
          label: `B1 ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateNL.id,
        },
        {
          voterIdentifier: `B2-${runId}`,
          label: `B2 ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateNL.id,
        },
      ],
    });

    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/dashboard`);

      await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });

      await expect(page.getByText(/2 votes to cast/i)).toBeVisible({ timeout: 3_000 });

      const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${session.id}`);
      const b = d.body.ballots?.[0];
      const [t1, t2] = d.body.tickets ?? [];

      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t1?.id,
        idempotencyKey: `b1-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      await page.reload();
      await expect(page.getByText(/1 vote to cast/i)).toBeVisible();

      await nlClient.post(`/api/v1/voting-sessions/${session.id}/vote`, {
        ticketId: t2?.id,
        idempotencyKey: `b2-${runId}`,
        choices: [{ ballotId: b?.id, optionId: b?.options[0]?.id }],
      });
      await page.reload();
      await expect(page.getByText(/votes? to cast/i)).toHaveCount(0);
    } finally {
      await context.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F29-09: Who runs a vote sees it on Home while it goes on, with the turnout @ui', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('running');
    const session = await createVotingSession(adminClient, {
      type: 'FORM_SECRET',
      name: `Running ${runId}`,
      isWeighted: false,
      publishedSince: new Date().toISOString(),
    });
    await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
      ballots: [{ text: 'Q', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
    });
    await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
      voters: [
        {
          voterIdentifier: `R1-${runId}`,
          label: `R1 ${runId}`,
          weight: 1,
          holderUserId: PERSONAS.delegateNL.id,
        },
      ],
    });
    const adminContext = await browser.newContext();
    const delegateContext = await browser.newContext();
    try {
      const adminPage = await adminContext.newPage();
      await loginAs(adminPage, PERSONAS.admin.id);
      await adminPage.goto(`${e2eEnv.baseUrl}/dashboard`);
      await expect(adminPage.getByRole('heading', { name: 'Next dates' })).toBeVisible();
      await expect(adminPage.getByRole('link', { name: session.name })).toHaveCount(0);

      await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
        endsAt: futureIso(20),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      await adminPage.reload();
      const running = adminPage.getByRole('region', { name: 'Votes going on' });
      await expect(running.getByRole('listitem').filter({ hasText: session.name })).toContainText(
        '0 of 1 voted',
      );

      const delegatePage = await delegateContext.newPage();
      await loginAs(delegatePage, PERSONAS.delegateNL.id);
      await delegatePage.goto(`${e2eEnv.baseUrl}/dashboard`);
      await expect(
        delegatePage.getByRole('link', { name: `Vote now: ${session.name}` }),
      ).toBeVisible();
      await expect(delegatePage.getByRole('region', { name: 'Votes going on' })).toHaveCount(0);

      await running.getByRole('link', { name: session.name }).click();
      await expect(adminPage).toHaveURL(new RegExp(`/voting/${session.id}/manage`));
      await adminPage.getByRole('button', { name: '+5 min' }).click();
      await expect(adminPage.getByText(/Voting now closes at/)).toBeVisible();
    } finally {
      await adminContext.close();
      await delegateContext.close();
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F29-08: Home says when the assembly goes live and leads to Now, without the details of the agenda @ui @sse', async ({
    adminClient,
    page,
  }) => {
    const runId = uniqueRunId('home');
    const event = await createEvent(adminClient, `Assembly ${runId}`);
    const today = new Date().toISOString().slice(0, 10);
    await adminClient.put(`/api/v1/events/${event.id}`, { name: event.name, startsOn: today });
    const agendaPath = `/api/v1/agenda/${event.id}`;
    const { body } = await adminClient.post<{ items: { id: string }[] }>(`${agendaPath}/items`, {
      title: `Budget ${runId}`,
    });
    const itemId = body.items[0]?.id;
    try {
      await adminClient.put(agendaPath, { isPublished: true });
      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/dashboard`);
      await expect(page.getByRole('heading', { name: event.name, exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'See the agenda' })).toBeVisible();

      await adminClient.put(`${agendaPath}/current`, { itemId });
      const summary = page.getByRole('region', { name: event.name });
      await expect(summary.getByText('Live now')).toBeVisible();
      await expect(page.getByRole('main').getByText(`Budget ${runId}`)).toHaveCount(0);
      await expect(page.getByTestId('item-clock')).toHaveCount(0);
      await page.getByRole('link', { name: 'Follow it live' }).click();
      await expect(page).toHaveURL(/\/now$/);
      await expect(page.getByRole('heading', { name: `Budget ${runId}`, level: 1 })).toBeVisible();
    } finally {
      await adminClient.delete(`/api/v1/agenda/items/${itemId}`);
      await adminClient.post(`/api/v1/events/${event.id}/archive`);
    }
  });

  test('T1-F29-07: Managing the links and Admin Statistics visibility differ cleanly by role @m5 @ui', async ({
    browser,
  }) => {
    const delCtx = await browser.newContext();
    const dashCtx = await browser.newContext();
    const adminCtx = await browser.newContext();
    try {
      const delPage = await delCtx.newPage();
      await loginAs(delPage, PERSONAS.delegateNL.id);
      await delPage.goto(`${e2eEnv.baseUrl}/dashboard`);
      await expect(delPage.getByRole('heading', { name: 'Next dates' })).toBeVisible();
      await expect(delPage.getByText(/statistics|engagement/i)).toHaveCount(0);

      const dashPage = await dashCtx.newPage();
      await loginViaCasUI(dashPage, PERSONAS.dashboardMgr.id);

      const adminPage = await adminCtx.newPage();
      await loginAs(adminPage, PERSONAS.admin.id);
      await adminPage.goto(`${e2eEnv.baseUrl}/dashboard`);
      const adminNav = adminPage.getByRole('navigation', { name: 'Primary navigation' });
      await expect(adminNav.getByRole('link', { name: 'Statistics' })).toBeVisible();

      // The useful links have their own page, which a phone reaches through "More"
      await delPage.setViewportSize({ width: 360, height: 740 });
      const phoneNav = delPage.getByRole('navigation', { name: 'Mobile bottom navigation' });
      await phoneNav.getByRole('button', { name: 'More' }).click();
      await phoneNav.getByRole('link', { name: 'Useful links' }).click();
      await expect(delPage.getByRole('heading', { level: 1, name: 'Useful links' })).toBeVisible();
      await expect(phoneNav.getByRole('link', { name: 'Useful links' })).toBeHidden();
      await expect(delPage.getByRole('button', { name: 'New link' })).toHaveCount(0);

      const name = `Link ${uniqueRunId('ui')}`;
      await dashPage.goto(`${e2eEnv.baseUrl}/links`);
      await dashPage.getByRole('button', { name: 'New link' }).click();
      const linkForm = dashPage.getByRole('dialog', { name: 'New link' });
      const saveLink = linkForm.getByRole('button', { name: 'Create' });
      await saveLink.click();
      await expect(linkForm.getByLabel('Title')).toBeFocused();
      await linkForm.getByLabel('Title').fill(name);
      await linkForm.getByLabel('Web address').fill('https://esn.org/handbook');
      await saveLink.click();
      await expect(dashPage.getByRole('link', { name })).toBeVisible();
      await chooseInRow(dashPage, name, 'Delete');
      await dashPage.getByRole('button', { name: 'Delete', exact: true }).click();
      await expect(dashPage.getByRole('link', { name })).toHaveCount(0);
    } finally {
      await delCtx.close();
      await dashCtx.close();
      await adminCtx.close();
    }
  });
});
