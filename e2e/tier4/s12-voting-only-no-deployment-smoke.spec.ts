import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 4 — S12: Minimalist Voting-Only NO Deployment & Full-Stack Smoke', () => {
    test('S12: Voting-only NO config hides Topics/Opps/Badges, completes mobile vote, passes WCAG AA & Zero-3P @m6 @a11y @zero-3p', async ({
      adminClient,
      anonClient,
      browser,
    }) => {
      const runId = uniqueRunId('s12');
      await withConfigBackup(adminClient, async () => {
        expect(
          (
            await patchConfig(adminClient, {
              hideQATopics: true,
              hideOpportunities: true,
              hideBadges: true,
              hideVoting: false,
              votingEntityLabel: 'Section',
            })
          ).status,
        ).toBe(200);

        const session = await createVotingSession(adminClient, {
          name: `VotingOnly ${runId}`,
          type: 'FORM_SECRET',
          isWeighted: false,
          publishedSince: new Date().toISOString(),
        });
        await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
          ballots: [{ text: `Motion ${runId}`, majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
        });
        await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
          voters: [
            {
              voterIdentifier: `NL-${runId}`,
              label: `ESN NL ${runId}`,
              weight: 1,
              holderUserId: PERSONAS.delegateNL.id,
            },
          ],
        });
        await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
          endsAt: futureIso(20),
          timezone: 'Europe/Brussels',
          sendOpenEmail: false,
        });

        const mobileCtx = await browser.newContext({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          isMobile: true,
        });
        const page = await mobileCtx.newPage();
        const guard = attachZeroThirdPartyGuard(page);
        const pageErrors: Error[] = [];
        page.on('pageerror', (e) => pageErrors.push(e));

        try {
          expect((await anonClient.get('/health')).status).toBe(200);

          await loginAs(page, PERSONAS.delegateNL.id, { navigateTo: '/dashboard' });
          const mobileNav = page.getByRole('navigation', { name: 'Mobile bottom navigation' });
          await expect(mobileNav.getByRole('link', { name: 'Home' })).toBeVisible();
          await expect(mobileNav.getByRole('link', { name: 'Voting' })).toBeVisible();
          await expect(page.getByRole('button', { name: /^Your account:/ })).toBeVisible();
          await expect(mobileNav.getByRole('link', { name: 'Topics' })).toHaveCount(0);
          await expect(mobileNav.getByRole('link', { name: 'Calls' })).toHaveCount(0);

          await page.goto(`${e2eEnv.baseUrl}/topics`);
          await expect(
            page.getByRole('heading', { name: 'This part of the app is switched off' }),
          ).toBeVisible();

          await page.goto(`${e2eEnv.baseUrl}/voting/${session.id}`);
          await assertWcagAA(page, 'S12 Voting-Only Mobile');
          await page.getByRole('radio', { name: 'Yes' }).click();
          await page.getByRole('button', { name: /submit/i }).click();
          await page
            .getByRole('dialog')
            .getByRole('button', { name: /confirm|submit/i })
            .click();
          await expect(page.getByText(/your vote was recorded/i)).toBeVisible();

          expect(pageErrors).toHaveLength(0);
          guard.assertNoThirdPartyRequests();
        } finally {
          guard.detach();
          await mobileCtx.close();
          await deleteVotingSession(adminClient, session.id);
        }
      });
    });
  });
