import type { Locator } from '@playwright/test';
import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createPngBuffer,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  withConfigBackup,
} from '../fixtures/index.js';

const PHONE = { width: 390, height: 844 };
const LAPTOP = { width: 1280, height: 800 };

const fontOf = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).fontFamily.split(',')[0]);

test.describe('Tier 1 — F39: The style of the ESN Visual Identity Manual', () => {
  test('T1-F39-01: Titles and text use the fonts of the manual, from our own server @m6 @ui @wcag @zero-3p', async ({
    page,
  }) => {
    const guard = attachZeroThirdPartyGuard(page);
    try {
      for (const viewport of [PHONE, LAPTOP]) {
        await page.setViewportSize(viewport);
        await page.goto(`${e2eEnv.baseUrl}/auth`);
        const title = page.getByRole('heading', { level: 1 });
        await expect(title).toBeVisible();
        expect(await fontOf(title)).toContain('Oswald');
        expect(await fontOf(page.locator('body'))).toContain('Lato');
        const loaded = await page.evaluate(async () => {
          await document.fonts.ready;
          const families: string[] = [];
          document.fonts.forEach((font) => {
            if (font.status === 'loaded') families.push(font.family.replaceAll('"', ''));
          });
          return families;
        });
        expect(loaded).toEqual(expect.arrayContaining(['Lato', 'Oswald']));
        await assertWcagAA(page, `Login page, ${viewport.width} pixels wide`);
      }
      guard.assertNoThirdPartyRequests();
    } finally {
      guard.detach();
    }
  });

  test('T1-F39-02: The logo of an organisation replaces the star and keeps its proportions @m6 @ui', async ({
    adminClient,
    page,
  }) => {
    const uploaded = await adminClient.uploadMultipart<{ id: string }>('/api/v1/media/images', {
      file: { name: 'logo.png', mimeType: 'image/png', buffer: createPngBuffer(500, 200) },
    });
    expect(uploaded.status).toBe(201);
    await loginViaCasUI(page, PERSONAS.admin.id);
    await withConfigBackup(adminClient, async () => {
      const update = await patchConfig(adminClient, {
        appTitle: 'ESN Havana Assembly',
        appLogoMediaId: uploaded.body.id,
      });
      expect(update.status).toBe(200);
      for (const viewport of [PHONE, LAPTOP]) {
        await page.setViewportSize(viewport);
        await page.goto(`${e2eEnv.baseUrl}/dashboard`);
        const logo = page.getByRole('img', { name: 'ESN Havana Assembly' });
        await expect(logo).toBeVisible();
        await expect
          .poll(async () => {
            const box = await logo.boundingBox();
            return box ? box.width / box.height : 0;
          })
          .toBeCloseTo(2.5, 1);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      }
    });
  });
});
