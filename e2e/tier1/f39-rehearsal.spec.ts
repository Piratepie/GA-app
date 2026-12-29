import type { Page } from '@playwright/test';
import { assertWcagAA, e2eEnv, expect, loginAs, PERSONAS, test } from '../fixtures/index.js';

const SMALL_PHONE = { width: 360, height: 740 };
const HOME = `${e2eEnv.baseUrl}/rehearsal/`;

async function play(page: Page, name: RegExp): Promise<void> {
  await page.getByRole('button', { name }).click();
  await expect(page.getByRole('heading', { name: 'Who do you want to play?' })).toHaveCount(0);
  await expect(page.getByTestId('rehearsal-bar')).toBeVisible();
}

async function assertFitsWidth(page: Page): Promise<void> {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(tooWide).toBeLessThanOrEqual(0);
}

test.describe('Tier 1 — F39: Rehearsal', () => {
  test.beforeEach(async ({ adminClient }) => {
    await adminClient.delete('/api/v1/rehearsal');
  });

  test.afterEach(async ({ adminClient }) => {
    await adminClient.delete('/api/v1/rehearsal');
  });

  test('T1-F39-01: The team rehearses a vote and the agenda on a laptop and a phone, and nothing of it reaches the real app @m6 @ui @wcag', async ({
    browser,
    page,
  }) => {
    const phoneContext = await browser.newContext({ viewport: SMALL_PHONE });
    try {
      const phone = await phoneContext.newPage();
      await Promise.all([loginAs(page, PERSONAS.admin.id), loginAs(phone, PERSONAS.admin.id)]);

      // Before the start there is nothing to join.
      await phone.goto(HOME);
      await expect(phone.getByText('There is no rehearsal at the moment.')).toBeVisible();
      await assertWcagAA(phone, 'No rehearsal');

      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=rehearsal`);
      await page.getByRole('button', { name: 'Start a rehearsal' }).click();
      await expect(page.getByText(/^Running since/)).toBeVisible({ timeout: 30_000 });
      await page.getByRole('button', { name: 'Let your team join' }).click();
      const sharing = page.getByRole('dialog', { name: 'Let your team join' });
      await expect(sharing.getByRole('link')).toHaveAttribute('href', '/rehearsal/');
      await assertWcagAA(page, 'Sharing a rehearsal');
      await sharing.getByRole('button', { name: 'Close dialog' }).click();
      await phone.goto(`${e2eEnv.baseUrl}/dashboard`);
      await phone.getByRole('link', { name: 'Join the rehearsal' }).click();
      await page.getByRole('link', { name: 'Open the rehearsal' }).click();

      await assertWcagAA(page, 'Choosing a practice person');
      await assertFitsWidth(phone);
      await play(page, /chair/i);
      await play(phone, /camelot/i);
      await expect(page.getByTestId('rehearsal-bar')).toContainText('Nothing here is real');

      // The chair opens a vote; the delegate votes, and the app votes for everybody else.
      await page.goto(`${HOME}voting`);
      await page
        .getByRole('link', { name: /Practice budget/ })
        .first()
        .click();
      const voteId = /voting\/([^/?]+)/.exec(page.url())?.[1];
      expect(voteId).toBeTruthy();
      await page.goto(`${HOME}voting/${voteId}/manage`);
      await page
        .getByRole('button', { name: /^(Open|Start)/ })
        .first()
        .click();
      const dialog = page.getByRole('dialog');
      if (await dialog.isVisible()) {
        await dialog.getByRole('button', { name: /^(Open|Start)/ }).click();
      }
      await phone.goto(`${HOME}voting/${voteId}`);
      await assertFitsWidth(phone);
      await assertWcagAA(phone, 'Practice vote on a phone');
      await page.getByRole('button', { name: 'Let the others vote' }).click();
      await expect(page.getByText(/\d+ votes cast\./)).toBeVisible();

      // The others ask for the floor, and the phone follows live.
      await page.goto(`${HOME}now`);
      await phone.goto(`${HOME}now`);
      await page.getByRole('button', { name: /^Start with/ }).click();
      await page.getByRole('button', { name: 'Let others ask to speak' }).click();
      await expect(page.getByText(/joined the speakers' list/)).toBeVisible();
      await expect(phone.getByText(/\d+ requests to speak/)).toBeVisible();
      await assertFitsWidth(phone);
      await assertWcagAA(page, 'Practice plenary');

      await page.goto(`${HOME}agenda`);
      await expect(page.getByRole('button', { name: 'Let others ask to speak' })).toBeVisible();

      // Another person, and back to the real app, which knows nothing about the vote.
      await phone.getByRole('link', { name: 'Choose another person' }).click();
      await play(phone, /observer/i);
      await phone.getByRole('link', { name: 'Leave the rehearsal' }).click();
      await expect(phone.getByTestId('rehearsal-bar')).toHaveCount(0);
      await phone.goto(`${e2eEnv.baseUrl}/voting/${voteId}`);
      await expect(phone.getByText('Practice budget')).toHaveCount(0);

      await page.goto(`${e2eEnv.baseUrl}/configurations?tab=rehearsal`);
      await page.getByRole('button', { name: 'End rehearsal' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'End rehearsal' }).click();
      await expect(page.getByRole('button', { name: 'Start a rehearsal' })).toBeVisible();
    } finally {
      await phoneContext.close();
    }
  });

  test('T1-F39-02: Only people with the permission can join @m6 @ui', async ({
    adminClient,
    page,
  }) => {
    await adminClient.post('/api/v1/rehearsal');
    await page.goto(HOME);
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/auth\?returnTo=%2Frehearsal/);
    await loginAs(page, PERSONAS.delegateNL.id);
    await expect(page.getByRole('link', { name: 'Join the rehearsal' })).toHaveCount(0);
    await page.goto(HOME);
    await expect(page.getByText('You cannot take part in rehearsals yet.')).toBeVisible();
  });
});
