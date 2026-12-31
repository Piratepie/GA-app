import type { Locator } from '@playwright/test';
import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createPngBuffer,
  e2eEnv,
  expect,
  loginAs,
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
    await loginAs(page, PERSONAS.admin.id);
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
            // Without the white edge that a logo for light pages gets on a dark part
            return logo.evaluate((image) => {
              const { paddingLeft, paddingTop } = getComputedStyle(image);
              const width = image.clientWidth - 2 * Number.parseFloat(paddingLeft);
              return width / (image.clientHeight - 2 * Number.parseFloat(paddingTop));
            });
          })
          .toBeCloseTo(2.5, 1);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      }
    });
  });

  test('T1-F39-03: Light or dark follows the device or the choice of the member, from the first pixel @ui @wcag', async ({
    page,
  }) => {
    const background = () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor.replaceAll(' ', ''));
    const LIGHT = 'rgb(255,255,255)';
    const DARK = 'rgb(30,30,30)';

    await page.emulateMedia({ colorScheme: 'dark' });
    // Without the app itself you see what the page looks like while it loads
    await page.route('**/assets/*.js', (route) => route.abort());
    await page.goto(`${e2eEnv.baseUrl}/auth`);
    expect(await background()).toBe(DARK);
    await page.unroute('**/assets/*.js');

    await loginAs(page, PERSONAS.delegateNL.id);
    await page.goto(`${e2eEnv.baseUrl}/profile`);
    const toLight = page.getByRole('button', { name: 'Use light colours' });
    const toDark = page.getByRole('button', { name: 'Use dark colours' });
    await expect(toLight).toBeVisible();
    expect(await background()).toBe(DARK);
    await assertWcagAA(page, 'Profile in dark mode');

    await toLight.click();
    await expect.poll(background).toBe(LIGHT);
    await page.reload();
    await expect(toDark).toBeVisible();
    expect(await background()).toBe(LIGHT);

    // With the keyboard, on a light device
    await page.emulateMedia({ colorScheme: 'light' });
    await toDark.focus();
    await page.keyboard.press('Enter');
    await expect(toLight).toBeFocused();
    await expect.poll(background).toBe(DARK);

    await page.emulateMedia({ media: 'print' });
    await expect.poll(background).toBe('rgb(255,255,255)');
  });

  test('T1-F39-04: Dark mode shows the dark logo, or else the usual one on white @ui', async ({
    adminClient,
    page,
  }) => {
    const upload = async (name: string) => {
      const { status, body } = await adminClient.uploadMultipart<{ id: string }>(
        '/api/v1/media/images',
        { file: { name, mimeType: 'image/png', buffer: createPngBuffer(500, 200) } },
      );
      expect(status).toBe(201);
      return body.id;
    };
    const usual = await upload('usual.png');
    const dark = await upload('dark.png');
    await page.emulateMedia({ colorScheme: 'dark' });
    await withConfigBackup(adminClient, async () => {
      const logo = page.getByRole('img', { name: 'ESN Havana Assembly' });
      for (const [appLogoDarkMediaId, shown, background] of [
        [null, usual, 'rgb(255, 255, 255)'],
        [dark, dark, 'rgba(0, 0, 0, 0)'],
      ] as const) {
        const update = await patchConfig(adminClient, {
          appTitle: 'ESN Havana Assembly',
          appLogoMediaId: usual,
          appLogoDarkMediaId,
        });
        expect(update.status).toBe(200);
        await page.goto(`${e2eEnv.baseUrl}/auth`);
        await expect(logo).toHaveAttribute('src', new RegExp(shown));
        await expect(logo).toHaveCSS('background-color', background);
      }
    });
  });
});
