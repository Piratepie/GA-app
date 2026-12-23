import fs from 'node:fs';
import { defineConfig, devices } from '@playwright/test';
import { e2eEnv } from './fixtures/env.js';

const systemChrome = '/usr/bin/google-chrome';
const executablePath =
  process.env.PLAYWRIGHT_CHROME_PATH ?? (fs.existsSync(systemChrome) ? systemChrome : undefined);

const chromiumLaunchOptions = {
  args: ['--disable-dev-shm-usage'],
  ...(executablePath ? { executablePath } : {}),
};

export default defineConfig({
  globalSetup: './global-setup.ts',
  workers: e2eEnv.workers,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    baseURL: e2eEnv.baseUrl,
    headless: e2eEnv.headless,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    timezoneId: 'Europe/Brussels',
    locale: 'en-US',
    launchOptions: chromiumLaunchOptions,
  },
  projects: [
    {
      name: 'tier1',
      testDir: './tier1',
      timeout: 45_000,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        launchOptions: chromiumLaunchOptions,
      },
    },
    {
      name: 'tier2',
      testDir: './tier2',
      timeout: 60_000,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        launchOptions: chromiumLaunchOptions,
      },
    },
    {
      name: 'tier3',
      testDir: './tier3',
      timeout: 90_000,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        launchOptions: chromiumLaunchOptions,
      },
    },
    {
      name: 'tier4',
      testDir: './tier4',
      timeout: 120_000,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        launchOptions: chromiumLaunchOptions,
      },
    },
  ],
});
