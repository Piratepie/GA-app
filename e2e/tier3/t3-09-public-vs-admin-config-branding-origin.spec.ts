import type { AuthUserDto } from '../fixtures/index.js';
import {
  createPngBuffer,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  parseImageDimensions,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 3 — T3-09: Public vs Admin Config × Inline Sharp Logo × Origin Display', () => {
    test('T3-09: Public config isolates admin fields, inline sharp logo thumbnail is immediately ready, and origin display updates live @m1 @ui @bug-fix', async ({
      adminClient,
      anonClient,
      browser,
      clientAs,
    }) => {
      const runId = uniqueRunId('t309');
      const nlClient = await clientAs('delegateNL');
      const itClient = await clientAs('delegateIT');

      await withConfigBackup(adminClient, async () => {
        // Public vs admin config separation (Bug #18)
        const pubRes = await anonClient.get<Record<string, unknown>>(
          '/api/v1/configurations/public',
        );
        expect(pubRes.status).toBe(200);
        for (const forbidden of [
          'administrators',
          'dashboardManagers',
          'opportunitiesManagers',
          'bannedUsers',
          'allowedCountries',
          'allowedSections',
          'roleMapping',
        ]) {
          expect(Object.hasOwn(pubRes.body, forbidden)).toBe(false);
        }
        expect((await anonClient.get('/api/v1/configurations')).status).toBe(401);
        expect((await nlClient.get('/api/v1/configurations')).status).toBe(403);

        // Upload 1200x900 PNG logo and verify 0ms synchronous sharp thumbnail
        const upload = await adminClient.uploadMultipart<{
          id: string;
          url: string;
          thumbnailUrl: string;
        }>('/api/v1/media/images', {
          file: {
            name: `logo-${runId}.png`,
            mimeType: 'image/png',
            buffer: createPngBuffer(1200, 900),
          },
        });
        expect(upload.status).toBe(201);
        const thumb = await anonClient.downloadBinary(upload.body.thumbnailUrl);
        expect(thumb.status).toBe(200);
        expect(thumb.headers['content-type']).toBe('image/webp');
        const dims = parseImageDimensions(thumb.buffer);
        expect(dims.width).toBe(600);
        expect(dims.height).toBe(450);

        // Apply branding, logo, timezone, and usersOriginDisplay='both'
        const saved = await patchConfig(adminClient, {
          appTitle: `ESN Test ${runId}`,
          appLogoMediaId: upload.body.id,
          timezone: 'Europe/Amsterdam',
          usersOriginDisplay: 'both',
        });
        expect(saved.status).toBe(200);
        expect(saved.body.appLogoUrl).toBe(`/api/v1/media/images/${upload.body.id}`);

        // Verify origin formatting across 'both', 'country', and 'section'
        const itBoth = await itClient.get<AuthUserDto>('/api/v1/auth/me');
        const nlBoth = await nlClient.get<AuthUserDto>('/api/v1/auth/me');
        expect(itBoth.body.origin).toBe('Italy - ESN Roma');
        expect(nlBoth.body.origin).toBe('Netherlands - ESN Leiden');

        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        try {
          await loginViaCasUI(page, PERSONAS.delegateIT.id);
          await page.goto(`${e2eEnv.baseUrl}/profile`);
          await expect(page.getByRole('main').getByText('Italy - ESN Roma')).toBeVisible();
          await expect(page.getByRole('link', { name: `ESN Test ${runId}` })).toBeVisible();
        } finally {
          await ctx.close();
        }

        expect((await patchConfig(adminClient, { usersOriginDisplay: 'country' })).status).toBe(
          200,
        );
        expect((await itClient.get<AuthUserDto>('/api/v1/auth/me')).body.origin).toBe('Italy');

        expect((await patchConfig(adminClient, { usersOriginDisplay: 'section' })).status).toBe(
          200,
        );
        expect((await itClient.get<AuthUserDto>('/api/v1/auth/me')).body.origin).toBe('ESN Roma');
      });
    });
  });
