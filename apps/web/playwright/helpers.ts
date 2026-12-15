import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const MAILPIT_API_URL = process.env.MAILPIT_API_URL ?? 'http://127.0.0.1:8025';

export async function loginViaFakeCas(page: Page, username: string): Promise<void> {
  await page.goto('/auth');
  await page.getByRole('link', { name: /Sign in with ESN Accounts/i }).click();
  await page.waitForSelector(`[data-testid="fake-cas-user-${username}"]`);
  await page.getByTestId(`fake-cas-user-${username}`).click();
}

export async function assertWcagAA(page: Page, contextName: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const serious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );

  const summary = serious
    .map(
      (v) =>
        `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join('; ')})`,
    )
    .join('\n');

  expect(serious, `WCAG 2.1 AA violations on ${contextName}:\n${summary}`).toHaveLength(0);
}

export function attachThirdPartyGuard(page: Page): {
  assertNoThirdPartyRequests: () => void;
} {
  const disallowed: string[] = [];
  const allowedHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

  page.on('request', (req) => {
    const url = req.url();
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) {
      return;
    }
    try {
      const parsed = new URL(url);
      if (!allowedHosts.has(parsed.hostname)) {
        disallowed.push(url);
      }
    } catch {
      // Ignore non-standard URLs
    }
  });

  return {
    assertNoThirdPartyRequests: () => {
      expect(
        disallowed,
        `Unexpected third-party browser requests detected:\n${disallowed.join('\n')}`,
      ).toEqual([]);
    },
  };
}
