import type { Browser, Page } from '@playwright/test';
import {
  type ApiClient,
  assertWcagAA,
  createAuthenticatedClient,
  createCategory,
  createEvent,
  createOpportunity,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

/** Common sizes: small and large Android phones, iPhones, a tablet both ways, and laptops. */
const TOUCH_SIZES = [
  { width: 320, height: 568 },
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 740, height: 360 },
  { width: 820, height: 1180 },
];
const LAPTOP_SIZES = [
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1536, height: 864 },
];

const LONG_NAME = 'Erasmus Student Network Universidad Politécnica de Valencia';
const LONG_WORD =
  'https://example.org/a-very-long-address-without-any-space-in-it-at-all/document.pdf';

/** Screens with a dialog to look at as well, the button that opens it, and the one to press first. */
const DIALOGS = [
  ['/agenda?', 'New item', 'Edit'],
  ['/agenda?', 'Live stream'],
  ['/voting', 'New vote'],
  ['/notifications', 'Notification settings'],
  ['/configurations?tab=events', 'New event'],
  ['/configurations?tab=organisations', 'New NO'],
  ['/configurations?tab=regions', 'New region'],
  ['/configurations?tab=roles', 'New role'],
] as const;

/** What does not fit on the screen, in words that point to the element. */
async function findProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const name = (element: Element) =>
      `<${element.tagName.toLowerCase()}> "${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40)}"`;
    const { scrollWidth, clientWidth } = document.documentElement;
    if (scrollWidth > clientWidth || window.innerWidth > window.screen.width) {
      problems.push(`the page scrolls sideways (${scrollWidth} > ${clientWidth})`);
    }
    const isInScroller = (element: Element | null): boolean => {
      if (!element || element === document.body) return false;
      return (
        ['auto', 'scroll'].includes(getComputedStyle(element).overflowX) ||
        isInScroller(element.parentElement)
      );
    };
    for (const element of Array.from(
      document.querySelectorAll('a, button, input, select, textarea, h1, h2, h3, dialog'),
    )) {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (box.width <= 1 || box.height <= 1 || style.visibility === 'hidden') continue;
      if ((box.right > clientWidth + 1 || box.left < -1) && !isInScroller(element)) {
        problems.push(`${name(element)} is partly outside the screen`);
      }
      if (
        element.matches('a, button') &&
        element.scrollWidth > element.clientWidth + 1 &&
        style.display !== 'inline'
      ) {
        problems.push(`the text of ${name(element)} is cut off`);
      }
      // WCAG 2.2, 2.5.8: links inside a sentence are the exception.
      if (
        element.matches('button, a') &&
        style.display !== 'inline' &&
        Math.min(box.width, box.height) < 24
      ) {
        problems.push(`${name(element)} is too small to tap`);
      }
    }
    for (const element of Array.from(document.querySelectorAll('body *'))) {
      const hasText = Array.from(element.childNodes).some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
      const box = element.getBoundingClientRect();
      // The bar at the bottom of a phone has no room for more, and drawings scale with the screen.
      if (!hasText || box.width <= 1 || box.height <= 1 || element.closest('nav, svg')) continue;
      const fontSize = Number.parseFloat(getComputedStyle(element).fontSize);
      if (fontSize < 13) problems.push(`the letters of ${name(element)} are small (${fontSize})`);
    }
    for (const field of Array.from(
      document.querySelectorAll('input, select, textarea, [contenteditable="true"]'),
    )) {
      const isTyped = !field.matches(
        '[type="checkbox"], [type="radio"], [type="file"], [type="color"]',
      );
      const isShown = field.getBoundingClientRect().width > 1;
      const fontSize = Number.parseFloat(getComputedStyle(field).fontSize);
      if (isTyped && isShown && fontSize < 16 && matchMedia('(pointer: coarse)').matches) {
        problems.push(`an iPhone zooms in on ${name(field)}, because its letters are small`);
      }
    }
    return problems;
  });
}

async function createContent(admin: ApiClient) {
  const run = uniqueRunId('size');
  const now = new Date().toISOString();
  const content = `<h2>${LONG_NAME}</h2><p>${LONG_WORD}</p><table><tr>${'<td>Column with text</td>'.repeat(8)}</tr></table>`;
  const event = await createEvent(admin, `${LONG_NAME} ${run}`);
  const category = await createCategory(admin, `Long category name ${run}`);
  // Made-up codes, because the list is shared with the other tests.
  const organisation = await admin.post<{ id: string }>('/api/v1/national-organisations', {
    code: 'QX',
    name: `${LONG_NAME} ${run}`,
    sectionCount: 500,
    hasVotingRight: true,
  });
  expect(organisation.status).toBe(201);
  const region = await admin.post<{ id: string }>('/api/v1/regions', {
    name: `${LONG_NAME} ${run}`,
    organisationCodes: ['QX'],
    coordinatorIds: [],
    updatedAt: null,
  });
  expect(region.status).toBe(201);
  const topic = { categoryId: category.id, eventId: event.id, content, publishedSince: now };
  const standard = await createTopic(admin, {
    ...topic,
    type: 'STANDARD',
    subjects: [{ type: 'SECTION', name: LONG_NAME }],
    name: `${LONG_NAME} ${run}`,
  });
  const live = await createTopic(admin, {
    ...topic,
    type: 'LIVE',
    name: `${LONG_NAME} live ${run}`,
  });
  const opportunity = await createOpportunity(admin, {
    name: `${LONG_NAME} ${run}`,
    content,
    contactEmail: 'elections@esn.test',
    publishedSince: now,
    expectedAttachments: [{ name: 'Motivation letter', required: true, sortOrder: 0 }],
  });
  const votes: string[] = [];
  for (const started of [false, true]) {
    const vote = await createVotingSession(admin, {
      name: `${LONG_NAME} ${run}`,
      type: 'FORM_PUBLIC',
      isWeighted: true,
      // The admin is in the GA CT, which cannot vote at an assembly, but has to see the open ballot
      ...(started ? {} : { eventId: event.id }),
      publishedSince: now,
    });
    await admin.put(`/api/v1/voting-sessions/${vote.id}/ballots`, {
      ballots: [{ text: LONG_NAME, majorityType: 'SIMPLE', options: ['In favour', LONG_NAME] }],
    });
    await admin.post(`/api/v1/voting-sessions/${vote.id}/voters`, {
      voters: ['A', 'B'].map((letter) => ({
        voterIdentifier: `${letter}-${run}-a-long-identifier`,
        label: `${LONG_NAME} ${letter}`,
        weight: 50,
        holderUserId: started ? PERSONAS.admin.id : PERSONAS.delegateNL.id,
      })),
    });
    if (started) {
      const start = await admin.post(`/api/v1/voting-sessions/${vote.id}/start`, {
        endsAt: futureIso(30),
        timezone: 'Europe/Brussels',
        sendOpenEmail: false,
      });
      expect(start.status).toBe(200);
    }
    votes.push(vote.id);
  }
  await admin.put(`/api/v1/events/${event.id}`, {
    name: event.name,
    startsOn: futureIso(90 * 24 * 60).slice(0, 10),
  });
  const published = await admin.get<{ organisations: object[] }>('/api/v1/national-organisations');
  const weights = await admin.put(`/api/v1/voting-weights/${event.id}`, {
    hasOnlineVoting: false,
    equalShare: { numerator: 1, denominator: 2 },
    basis: published.body.organisations,
  });
  expect(weights.status).toBe(200);
  const proposal = await admin.post<{ id: string; updatedAt: string }>('/api/v1/proposals', {
    eventId: event.id,
    kind: 'STATUTES',
    proposer: 'ORGANISATION',
    proposerName: LONG_NAME,
    title: LONG_NAME,
    rationale: LONG_WORD,
    currentText: `${LONG_NAME} ${LONG_WORD}`,
    proposedText: LONG_WORD,
  });
  expect(proposal.status).toBe(201);
  const question = await admin.post<{ id: string }>(`/api/v1/topics/${standard.id}/posts`, {
    kind: 'QUESTION',
    summary: LONG_NAME,
    text: LONG_WORD,
  });
  await admin.post(`/api/v1/topics/${standard.id}/posts`, {
    kind: 'ANSWER',
    parentId: question.body.id,
    text: `${LONG_NAME} ${LONG_WORD}`,
  });
  const article = await admin.post<{ id: string }>('/api/v1/communications', {
    name: `${LONG_NAME} ${LONG_WORD}`,
    brief: LONG_WORD,
    content,
    date: now,
    authorName: LONG_NAME,
    isPinned: true,
    eventId: event.id,
  });
  expect(article.status).toBe(201);
  const entry = await admin.post<{ id: string }>('/api/v1/calendar', {
    type: 'TASK',
    name: `${LONG_NAME} ${LONG_WORD}`,
    startsAt: now,
    endsAt: futureIso(3 * 24 * 60),
    location: LONG_WORD,
    target: LONG_NAME,
    action: LONG_NAME,
    description: content,
    eventId: event.id,
    links: [
      { type: 'COMMUNICATION', id: article.body.id },
      { type: 'TOPIC', id: standard.id },
      { type: 'OPPORTUNITY', id: opportunity.id },
    ],
  });
  expect(entry.status).toBe(201);
  const delegation = await admin.put<{ id: string }>(
    `/api/v1/delegations/${event.id}/${organisation.body.id}`,
    { delegateIds: [PERSONAS.delegateNL.id], votingDelegateId: PERSONAS.delegateNL.id },
  );
  expect(delegation.status).toBe(200);
  // A seat that does not follow the registrations yet, so that the voter list says so.
  await admin.post(`/api/v1/voting-sessions/${votes[0]}/voters`, {
    voters: [{ voterIdentifier: 'QX', label: `${LONG_NAME} QX`, weight: 50 }],
  });
  const agenda = `/api/v1/agenda/${event.id}`;
  const item = await admin.post<{ items: { id: string }[] }>(`${agenda}/items`, {
    title: LONG_NAME,
    topicId: standard.id,
    votingSessionId: votes[0],
  });
  await admin.put(`${agenda}/current`, { itemId: item.body.items[0]?.id });
  await admin.put(agenda, { isPublished: true });
  for (const status of ['ACCEPTED', 'DECLINED', null]) {
    const text = `${LONG_NAME} ${LONG_WORD} ${status}`;
    const { body } = await admin.post<{ amendments: { id: string; text: string }[] }>(
      `${agenda}/amendments`,
      { itemId: item.body.items[0]?.id, text },
    );
    const id = body.amendments.find((amendment) => amendment.text === text)?.id;
    const answer = { status, answer: LONG_WORD, previousAnsweredAt: null };
    if (status) expect((await admin.put(`${agenda}/amendments/${id}`, answer)).status).toBe(200);
  }
  await admin.put(`/api/v1/agenda/${event.id}`, { streamUrl: 'https://youtu.be/aB3_-xyz789' });

  const legal = await admin.post<{ id: string }>('/api/v1/legal-documents', {
    title: `${LONG_NAME} ${LONG_WORD}`,
    content: `<h2>${LONG_NAME}</h2><p>${LONG_WORD}</p>`,
    isPublished: true,
  });
  expect(legal.status).toBe(201);

  const decision = await admin.post<{ id: string }>('/api/v1/decisions', {
    decidedOn: '2019-04-14',
    assembly: `${LONG_NAME} ${run}`,
    title: `${LONG_NAME} ${LONG_WORD}`,
    outcome: 'ADOPTED',
    result: LONG_WORD,
    inFavour: 1_234_567,
    against: 1_234_567,
    abstentions: 1_234_567,
    text: LONG_WORD,
    sourceUrl: LONG_WORD,
  });
  expect(decision.status).toBe(201);

  const rehearsal = await admin.post('/api/v1/rehearsal');
  expect(rehearsal.status).toBe(200);

  return {
    paths: [
      '/rehearsal/',
      '/dashboard',
      '/links',
      `/now?event=${event.id}`,
      '/legal',
      '/legal/new',
      `/legal/${legal.body.id}`,
      `/legal/${legal.body.id}/edit`,
      `/agenda?event=${event.id}`,
      `/agenda?event=${event.id}&view=calendar`,
      `/agenda?event=${event.id}&tab=questions`,
      `/agenda/history?event=${event.id}`,
      `/agenda/projector?event=${event.id}`,
      `/voting/starting-country?event=${event.id}`,
      `/voting/starting-country/projector?event=${event.id}`,
      `/proposals?event=${event.id}`,
      `/proposals/new?event=${event.id}`,
      `/proposals/${proposal.body.id}`,
      `/proposals/${proposal.body.id}/edit`,
      '/decisions',
      '/decisions/new',
      `/decisions/${decision.body.id}`,
      `/decisions/${decision.body.id}/edit`,
      '/topics',
      '/topics/search',
      '/topics/new',
      `/topics/overview?eventId=${event.id}`,
      `/topics/${standard.id}`,
      `/topics/${standard.id}?post=${question.body.id}`,
      `/topics/${standard.id}/edit`,
      `/topics/${live.id}`,
      `/topics/${live.id}/projector`,
      '/opportunities',
      '/opportunities/search',
      '/opportunities/new',
      `/opportunities/${opportunity.id}`,
      '/calendar',
      '/calendar?view=list',
      '/calendar?connect=app',
      '/calendar?connect=mine',
      `/calendar/new?linkType=COMMUNICATION&linkId=${article.body.id}&linkName=${LONG_NAME}`,
      `/calendar/${entry.body.id}`,
      `/calendar/${entry.body.id}/edit`,
      '/news',
      '/news/search',
      '/news/new',
      `/news/${article.body.id}`,
      `/news/${article.body.id}/edit`,
      '/voting',
      '/voting/search',
      `/voting/delegates?event=${event.id}`,
      `/voting/delegates/edit?event=${event.id}&organisation=${organisation.body.id}`,
      `/voting/weights?event=${event.id}`,
      `/voting/${votes[0]}/manage`,
      `/voting/${votes[0]}/manage?tab=voters`,
      `/voting/${votes[1]}/manage`,
      `/voting/${votes[1]}`,
      '/statistics?period=year',
      '/statistics?period=custom&from=2026-01-01&until=2027-12-31',
      '/notifications',
      '/profile',
      '/configurations',
      ...[
        'general',
        'modules',
        'assembly',
        'access',
        'roles',
        'emails',
        'categories',
        'events',
        'organisations',
        'regions',
        'badges',
        'privacy',
        'rehearsal',
        'activity',
      ].map((tab) => `/configurations?tab=${tab}`),
    ],
    remove: async () => {
      await admin.delete('/api/v1/rehearsal');
      await admin.delete(`/api/v1/legal-documents/${legal.body.id}`);
      await admin.delete(`/api/v1/calendar/${entry.body.id}`);
      await admin.delete(`/api/v1/communications/${article.body.id}`);
      await admin.delete(`/api/v1/decisions/${decision.body.id}`);
      await admin.delete(`/api/v1/proposals/${proposal.body.id}`);
      for (const id of votes) await deleteVotingSession(admin, id);
      await admin.delete(`/api/v1/opportunities/${opportunity.id}`);
      for (const { id } of [standard, live]) await admin.delete(`/api/v1/topics/${id}`);
      await admin.delete(`/api/v1/categories/${category.id}`);
      await admin.delete(`/api/v1/delegations/${delegation.body.id}`);
      await admin.delete(`/api/v1/regions/${region.body.id}`);
      await admin.delete(`/api/v1/national-organisations/${organisation.body.id}`);
      // An event with an agenda or proposals cannot be deleted.
      await admin.post(`/api/v1/events/${event.id}/archive`);
    },
  };
}

async function checkAll(
  browser: Browser,
  paths: string[],
  sizes: { width: number; height: number }[],
  isMobile: boolean,
): Promise<string[]> {
  const context = await browser.newContext({
    viewport: sizes[0],
    isMobile,
    hasTouch: isMobile,
  });
  const problems: string[] = [];
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    await loginAs(page, PERSONAS.admin.id);
    for (const path of paths) {
      await page.goto(`${e2eEnv.baseUrl}${path}`);
      await expect(page.locator('h1').first(), path).toBeVisible();
      await expect(page.locator('.animate-pulse')).toHaveCount(0);
      // Its own name in front of that of the app, to tell tabs and bookmarks apart.
      await expect(page, `the browser tab of ${path}`).toHaveTitle(/. - ./);
      const check = async (where: string) => {
        for (const size of sizes) {
          await page.setViewportSize(size);
          const found = await findProblems(page);
          problems.push(...found.map((problem) => `${size.width}px ${where}: ${problem}`));
        }
      };
      await check(path);
      if (path.endsWith('/manage')) {
        for (const tab of (await page.getByRole('tab').all()).slice(1)) {
          await tab.click();
          await check(`${path}, tab "${await tab.textContent()}"`);
        }
      }
      const [, dialogButton, firstButton] =
        DIALOGS.find(
          ([start]) => path === start || (start.includes('?') && path.startsWith(start)),
        ) ?? [];
      if (firstButton) {
        await page.getByRole('button', { name: firstButton, exact: true }).click();
        await check(`${path}, "${firstButton}"`);
      }
      if (dialogButton) {
        await page.getByRole('button', { name: dialogButton }).first().click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await check(`${path}, "${dialogButton}"`);
      }
    }
  } finally {
    await context.close();
  }
  return problems;
}

/** Colours that were made for a white page are the usual mistake here. */
async function checkDark(browser: Browser, paths: string[], isMobile: boolean): Promise<void> {
  const viewport = isMobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const context = await browser.newContext({
    viewport,
    isMobile,
    colorScheme: 'dark',
  });
  try {
    const page = await context.newPage();
    await loginAs(page, PERSONAS.admin.id);
    for (const path of paths) {
      await page.goto(`${e2eEnv.baseUrl}${path}`);
      await expect(page.locator('h1').first(), path).toBeVisible();
      await expect(page.locator('.animate-pulse')).toHaveCount(0);
      await assertWcagAA(page, `${path} in dark mode`);
    }
  } finally {
    await context.close();
  }
}

/** Somebody who reads with letters of twice the size may only have to scroll down. */
async function checkLargeText(browser: Browser, paths: string[]): Promise<string[]> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const problems: string[] = [];
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.fontSize = '200%';
      });
    });
    await loginAs(page, PERSONAS.admin.id);
    for (const path of paths) {
      await page.goto(`${e2eEnv.baseUrl}${path}`);
      await expect(page.locator('h1').first(), path).toBeVisible();
      await expect(page.locator('.animate-pulse')).toHaveCount(0);
      const found = await page.evaluate(() => {
        const { clientWidth } = document.documentElement;
        const sticksOut = (element: Element) =>
          element.getBoundingClientRect().right > clientWidth + 1;
        // Not what is inside a table or a row of tabs that scrolls by itself.
        const isInScroller = (element: Element | null): boolean =>
          element !== null &&
          element !== document.body &&
          (getComputedStyle(element).overflowX !== 'visible' ||
            isInScroller(element.parentElement));
        const outside = Array.from(document.querySelectorAll('body *'))
          .filter((element) => sticksOut(element) && !isInScroller(element.parentElement))
          .filter((element) => !Array.from(element.children).some(sticksOut))
          .map(
            (element) =>
              `<${element.tagName.toLowerCase()}> "${element.textContent?.slice(0, 40)}" sticks out`,
          );
        return outside;
      });
      problems.push(...found.map((problem) => `${path}: ${problem}`));
    }
  } finally {
    await context.close();
  }
  return problems;
}

test.describe('Tier 1 — F38: Phones, tablets and laptops', () => {
  let sharedAdmin: ApiClient | null = null;
  let sharedContent: Awaited<ReturnType<typeof createContent>> | null = null;

  test.beforeAll(async () => {
    sharedAdmin = await createAuthenticatedClient(PERSONAS.admin.id, 'dev');
    sharedContent = await createContent(sharedAdmin);
  });

  test.afterAll(async () => {
    try {
      await sharedContent?.remove();
    } finally {
      await sharedAdmin?.dispose();
      sharedContent = null;
      sharedAdmin = null;
    }
  });

  test('T1-F38-01: Every screen fits on every common size, with long names @m6 @ui', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    if (!sharedContent) throw new Error('Shared F38 content was not initialized');
    const { paths } = sharedContent;
    const problems = await Promise.all([
      checkAll(browser, paths, TOUCH_SIZES, true),
      checkAll(browser, paths, LAPTOP_SIZES, false),
    ]);
    expect(problems.flat()).toEqual([]);
  });

  test('T1-F38-04: The new vote fits on a short phone, even after switching tabs @ui @wcag', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: TOUCH_SIZES[0],
      isMobile: true,
      hasTouch: true,
    });
    try {
      const page = await context.newPage();
      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting`);
      const trigger = page.getByRole('button', { name: 'New vote' });
      await trigger.tap();
      const dialog = page.getByRole('dialog', { name: 'New vote' });
      const create = dialog.getByRole('button', { name: 'Create', exact: true });
      const name = dialog.getByLabel('Name', { exact: true });
      await expect(create).toBeInViewport({ ratio: 1 });
      await dialog.getByRole('tab', { name: 'Advanced' }).tap();
      await expect(create).toBeInViewport({ ratio: 1 });
      await create.tap();
      await expect(name).toBeFocused();
      await name.fill('Short phone draft');
      await dialog.getByRole('tab', { name: 'Advanced' }).tap();
      await dialog.getByRole('tab', { name: 'Setup' }).tap();
      await expect(name).toHaveValue('Short phone draft');
      await assertWcagAA(page, 'New vote on a short phone');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    } finally {
      await context.close();
    }
  });

  test('T1-F38-02: Every screen is readable in dark mode @ui @wcag', async ({ browser }) => {
    test.setTimeout(120_000);
    if (!sharedContent) throw new Error('Shared F38 content was not initialized');
    const { paths } = sharedContent;
    // Half of the screens on a phone and half on a laptop: the colours are the same on both
    await Promise.all([
      checkDark(
        browser,
        paths.filter((_, index) => index % 2 === 0),
        true,
      ),
      checkDark(
        browser,
        paths.filter((_, index) => index % 2 === 1),
        false,
      ),
    ]);
  });

  test('T1-F38-03: Text of twice the size still fits on a phone @ui @wcag', async ({ browser }) => {
    test.setTimeout(120_000);
    if (!sharedContent) throw new Error('Shared F38 content was not initialized');
    // Nobody reads the big screen on a phone.
    const paths = sharedContent.paths.filter((path) => !path.includes('projector'));
    const problems = await Promise.all(
      [0, 1].map((half) =>
        checkLargeText(
          browser,
          paths.filter((_, index) => index % 2 === half),
        ),
      ),
    );
    expect(problems.flat()).toEqual([]);
  });
});
