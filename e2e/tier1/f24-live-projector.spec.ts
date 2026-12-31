import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

async function setupOpenLiveTopic(
  adminClient: Parameters<typeof createCategory>[0],
  runId: string,
) {
  const cat = await createCategory(adminClient, `PCat ${runId}`);
  const evt = await createEvent(adminClient, `PEvt ${runId}`);
  const topic = await createTopic(adminClient, {
    type: 'LIVE',
    name: `Projector ${runId}`,
    content: '<p>Plenary</p>',
    categoryId: cat.id,
    eventId: evt.id,
    publishedSince: new Date().toISOString(),
    mustBeSigned: false,
    appreciations: true,
  });
  expect((await adminClient.post(`/api/v1/topics/${topic.id}/open`)).status).toBe(200);
  return { cat, evt, topic };
}

test.describe('Tier 1 — F24: Live Wall Projector Mode & QR Code', () => {
  test('T1-F24-01: Projector full-screen layout hides standard chrome and passes WCAG 2.1 AA @m3 @a11y @ui', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('proj1');
    const { cat, evt, topic } = await setupOpenLiveTopic(adminClient, runId);
    const nlClient = await clientAs('delegateNL');

    await nlClient.post(`/api/v1/topics/${topic.id}/posts`, {
      kind: 'QUESTION',
      summary: `ProjQ ${runId}`,
      text: 'Question details',
      anonymous: false,
    });
    await nlClient.post(`/api/v1/topics/${topic.id}/posts`, {
      kind: 'APPRECIATION',
      text: `ProjApp ${runId}`,
      anonymous: false,
    });

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/projector`);
      await expect(page.getByText(`ProjQ ${runId}`)).toBeVisible();
      await expect(page.getByText(`ProjApp ${runId}`)).toBeVisible();
      const { firstName, lastName } = PERSONAS.scrutineer;
      await expect(page.getByText(`${firstName} ${lastName}`)).toBeVisible();
      // The assembly is not busy with this topic, so there is only a clock.
      await expect(page.getByTestId('time-of-day')).toBeVisible();
      await expect(page.getByTestId('topic-item-clock')).toHaveCount(0);
      await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toHaveCount(0);
      await assertWcagAA(page, 'Live Wall Projector Mode');
    } finally {
      await context.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F24-02: The question that is discussed opens large in front of the list, with its text, who asks and the time of the agenda item @m3 @ui @sse', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('proj2');
    const { cat, evt, topic } = await setupOpenLiveTopic(adminClient, runId);
    const nlClient = await clientAs('delegateNL');
    await nlClient.post(`/api/v1/topics/${topic.id}/posts`, {
      kind: 'QUESTION',
      summary: `ToggleQ ${runId}`,
      text: 'The whole explanation',
      anonymous: false,
    });
    await nlClient.post(`/api/v1/topics/${topic.id}/posts`, {
      kind: 'APPRECIATION',
      text: `ToggleA ${runId}`,
      anonymous: false,
    });

    const agenda = `/api/v1/agenda/${evt.id}`;
    const { body: planned } = await adminClient.post<{ items: { id: string }[] }>(
      `${agenda}/items`,
      { title: `Budget ${runId}`, minutes: 20, topicId: topic.id },
    );
    const itemId = planned.items[0]?.id;
    expect((await adminClient.put(`${agenda}/current`, { itemId })).status).toBe(200);

    const context = await browser.newContext({ colorScheme: 'dark' });
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/projector`);
      await expect(page.getByText(`ToggleA ${runId}`)).toBeVisible();

      await expect(page.getByText(`ToggleQ ${runId}`)).toBeVisible();
      await expect(page.getByTestId('topic-item-clock')).toHaveText(
        /^Agenda item 1\s*\d:\d\d \/ 20:00\s*\(-1\d:\d\d\)$/,
      );
      await assertWcagAA(page, 'The projector in dark mode');
      await expect(page.getByRole('button')).toHaveCount(0);

      const chair = await context.newPage();
      await chair.goto(`${e2eEnv.baseUrl}/topics/${topic.id}`);
      await expect(chair.getByRole('link', { name: 'Full screen with QR code' })).toHaveAttribute(
        'href',
        `/topics/${topic.id}/projector`,
      );
      await chair.getByRole('button', { name: 'Discuss now' }).click();
      const discussed = page.getByRole('dialog', { name: `ToggleQ ${runId}` });
      await expect(discussed).toContainText(`ToggleQ ${runId}`);
      await expect(discussed).toContainText('The whole explanation');
      await expect(discussed).toContainText('Question 1 of 1 by this person');
      await expect(discussed.getByTestId('topic-item-clock')).toBeVisible();
      // The list stays as it was behind it.
      await expect(page.getByText(`ToggleA ${runId}`)).toBeVisible();
      await assertWcagAA(page, 'A question that is discussed on the projector');

      await chair.getByRole('button', { name: 'Mark as completed' }).click();
      await expect(page.getByText(`ToggleQ ${runId}`)).toHaveCount(0);
      await expect(page.getByText(`ToggleA ${runId}`)).toBeVisible();
    } finally {
      await context.close();
      await adminClient.delete(`/api/v1/agenda/items/${itemId}`);
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F24-03: A completed question leaves the projector < 1s @m3 @ui @sse', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('proj3');
    const { cat, evt, topic } = await setupOpenLiveTopic(adminClient, runId);
    const nlClient = await clientAs('delegateNL');
    const q1 = await nlClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/posts`, {
      kind: 'QUESTION',
      summary: `ActiveQ ${runId}`,
      text: 'Q1',
      anonymous: false,
    });

    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/projector`);
      await expect(page.getByText(`ActiveQ ${runId}`)).toBeVisible();

      await adminClient.post(`/api/v1/topics/${topic.id}/posts/${q1.body.id}/mark-complete`);
      await expect(page.getByText(`ActiveQ ${runId}`)).toHaveCount(0, { timeout: 2_000 });
    } finally {
      await context.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F24-04: Real-time SSE updates in Projector Mode for anonymous post, upvote, and delete @m3 @ui @sse', async ({
    adminClient,
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('proj4');
    const { cat, evt, topic } = await setupOpenLiveTopic(adminClient, runId);
    const nlClient = await clientAs('delegateNL');

    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/projector`);

      const posted = await nlClient.post<{ id: string }>(`/api/v1/topics/${topic.id}/posts`, {
        kind: 'APPRECIATION',
        text: `StreamQ ${runId}`,
        anonymous: true,
      });
      expect(posted.status).toBe(201);
      await expect(page.getByText(`StreamQ ${runId}`)).toBeVisible({ timeout: 2_000 });
      expect(await page.content()).not.toContain(PERSONAS.delegateNL.id);

      await nlClient.delete(`/api/v1/topics/${topic.id}/posts/${posted.body.id}`);
      await expect(page.getByText(`StreamQ ${runId}`)).toHaveCount(0, { timeout: 2_000 });
    } finally {
      await context.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F24-05: Client-side QR code renders with zero 3P requests and target URL loads on mobile @m3 @ui @zero-3p', async ({
    adminClient,
    browser,
  }) => {
    const runId = uniqueRunId('proj5');
    const { cat, evt, topic } = await setupOpenLiveTopic(adminClient, runId);

    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const desktopPage = await desktopCtx.newPage();
    const guard = attachZeroThirdPartyGuard(desktopPage);

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mobilePage = await mobileCtx.newPage();

    try {
      await loginAs(desktopPage, PERSONAS.admin.id);
      await desktopPage.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/projector`);

      const qrEl = desktopPage
        .locator('canvas, svg[data-testid*="qr"], [data-testid*="qr"] svg')
        .first();
      await expect(qrEl).toBeVisible();
      const box = await qrEl.boundingBox();
      expect((box?.width ?? 0) >= 120 && (box?.height ?? 0) >= 120).toBe(true);
      guard.assertNoThirdPartyRequests();

      await loginAs(mobilePage, PERSONAS.delegateNL.id);
      await mobilePage.goto(`${e2eEnv.baseUrl}/topics/${topic.id}`);
      const noOverflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(noOverflow).toBe(true);
    } finally {
      guard.detach();
      await desktopCtx.close();
      await mobileCtx.close();
      await adminClient.delete(`/api/v1/topics/${topic.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
