// Takes a picture of a page as a test account, on a laptop and on a phone.
// The app has to be running: scripts/e2e.sh --serve
//
//   pnpm --filter e2e exec node screenshot.mjs <account> <path> <folder>
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const [account, page = '/', folder = '../.tmp/screenshots'] = process.argv.slice(2);
if (!account) throw new Error('Usage: screenshot.mjs <account> <path> <folder>');

const chrome = process.env.PLAYWRIGHT_CHROME_PATH;
const browser = await chromium.launch(chrome ? { executablePath: chrome } : {});
const problems = [];
fs.mkdirSync(folder, { recursive: true });

for (const [device, width, height] of [
  ['laptop', 1280, 800],
  ['phone', 390, 844],
]) {
  const context = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    viewport: { width, height },
  });
  const login = await context.request.post('/api/v1/auth/dev/login', { data: { userId: account } });
  if (!login.ok()) throw new Error(`Cannot sign in as ${account}: ${await login.text()}`);

  const tab = await context.newPage();
  tab.on('pageerror', (error) => problems.push(`${device}: ${error.message}`));
  tab.on('response', (response) => {
    if (response.status() >= 400)
      problems.push(`${device}: ${response.status()} ${response.url()}`);
  });
  await tab.goto(page);
  // Not "networkidle": the live connection of the app never goes idle
  await tab.waitForTimeout(2000);

  const file = path.resolve(folder, `${page.replaceAll(/\W+/g, '-')}-${account}-${device}.png`);
  await tab.screenshot({ path: file, fullPage: true });
  console.log(file);
}

await browser.close();
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
}
