import {
  attachZeroThirdPartyGuard,
  e2eEnv,
  expect,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

interface PublicConfigDto {
  appTitle: string;
  appSubtitle: string;
  supportEmail: string;
  appLogoMediaId: string | null;
  appLogoUrl: string | null;
  appLogoDarkMediaId: string | null;
  appLogoDarkUrl: string | null;
  timezone: string;
  usersOriginDisplay: 'country' | 'section' | 'both';
  hideQATopics: boolean;
  hideOpportunities: boolean;
  hideVoting: boolean;
  hideBadges: boolean;
  enabledLanguages: string[];
  defaultLanguage: string;
  votingEntityLabel: string;
  privacyPolicyUrl: string;
  legalEntityName: string;
  authProviders: { cas: boolean; dev: boolean };
}

test.describe
  .serial('Tier 1 — F06: Public App Configuration', () => {
    test('T1-F06-01: Unauthenticated GET /api/v1/configurations/public returns 200 with all public branding & toggle defaults @m1', async ({
      anonClient,
    }) => {
      const res = await anonClient.get<PublicConfigDto>('/api/v1/configurations/public');
      expect(res.status).toBe(200);
      expect(typeof res.body.appTitle).toBe('string');
      expect(res.body.appTitle.length).toBeGreaterThan(0);
      expect(typeof res.body.appSubtitle).toBe('string');
      expect(typeof res.body.supportEmail).toBe('string');
      expect(typeof res.body.timezone).toBe('string');
      expect(['country', 'section', 'both']).toContain(res.body.usersOriginDisplay);
      expect(typeof res.body.hideQATopics).toBe('boolean');
      expect(typeof res.body.hideOpportunities).toBe('boolean');
      expect(typeof res.body.hideVoting).toBe('boolean');
      expect(typeof res.body.hideBadges).toBe('boolean');
      expect(res.body.enabledLanguages).toContain('en');
      expect(res.body.defaultLanguage).toBe('en');
      expect(typeof res.body.votingEntityLabel).toBe('string');
      expect(typeof res.body.privacyPolicyUrl).toBe('string');
      expect(typeof res.body.legalEntityName).toBe('string');
      expect(typeof res.body.authProviders.cas).toBe('boolean');
      expect(typeof res.body.authProviders.dev).toBe('boolean');
    });

    test('T1-F06-02: Public config reflects admin branding updates immediately @m1', async ({
      adminClient,
      anonClient,
    }) => {
      const runId = uniqueRunId('pubcfg');
      await withConfigBackup(adminClient, async () => {
        const update = await patchConfig(adminClient, {
          appTitle: `ESN NL AGM ${runId}`,
          appSubtitle: `Spring Assembly ${runId}`,
          votingEntityLabel: 'Section',
          legalEntityName: 'ESN Netherlands',
          privacyPolicyUrl: 'https://esn-nl.org/privacy',
        });
        expect(update.status).toBe(200);

        const pubRes = await anonClient.get<PublicConfigDto>('/api/v1/configurations/public');
        expect(pubRes.status).toBe(200);
        expect(pubRes.body.appTitle).toBe(`ESN NL AGM ${runId}`);
        expect(pubRes.body.appSubtitle).toBe(`Spring Assembly ${runId}`);
        expect(pubRes.body.votingEntityLabel).toBe('Section');
        expect(pubRes.body.legalEntityName).toBe('ESN Netherlands');
        expect(pubRes.body.privacyPolicyUrl).toBe('https://esn-nl.org/privacy');
      });
    });

    test('T1-F06-03: Login screen /auth renders public branding and makes zero third-party network requests @m1 @ui @zero-3p', async ({
      anonClient,
      browser,
    }) => {
      const pubRes = await anonClient.get<PublicConfigDto>('/api/v1/configurations/public');
      expect(pubRes.status).toBe(200);

      const context = await browser.newContext();
      const page = await context.newPage();
      const netGuard = attachZeroThirdPartyGuard(page, { allowFakeCas: false });
      try {
        await page.goto(`${e2eEnv.baseUrl}/auth`);
        await expect(
          page.getByRole('heading', { level: 1, name: pubRes.body.appTitle }),
        ).toBeVisible();
        await expect(page.getByRole('link', { name: /sign in with esn accounts/i })).toBeVisible();
        await expect(page).toHaveTitle(new RegExp(pubRes.body.appTitle));
        netGuard.assertNoThirdPartyRequests();
      } finally {
        netGuard.detach();
        await context.close();
      }
    });

    test('T1-F06-04: Logged-in regular member reads GET /api/v1/configurations/public @m1', async ({
      clientAs,
    }) => {
      const delClient = await clientAs('delegateNL');
      const res = await delClient.get<PublicConfigDto>('/api/v1/configurations/public');
      expect(res.status).toBe(200);
      expect(res.body.appTitle.length).toBeGreaterThan(0);
      expect(res.body.authProviders.cas).toBe(true);
    });

    test('T1-F06-05: Public config exposes language and origin display metadata cleanly @m1', async ({
      anonClient,
    }) => {
      const res = await anonClient.get<PublicConfigDto>('/api/v1/configurations/public');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.enabledLanguages)).toBe(true);
      expect(res.body.enabledLanguages.length).toBeGreaterThan(0);
      expect(res.body.enabledLanguages).toContain(res.body.defaultLanguage);
      expect(['country', 'section', 'both']).toContain(res.body.usersOriginDisplay);
    });
  });
