import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

export async function assertWcagAA(page: Page, screenLabel: string): Promise<void> {
  await page.waitForLoadState('domcontentloaded');
  // Halfway through a colour transition the contrast is not what people get to read.
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished),
    ),
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const blocking = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );

  const summary = blocking.map((v) => ({
    id: v.id,
    impact: v.impact,
    description: v.description,
    helpUrl: v.helpUrl,
    targets: v.nodes.map((n) => n.target),
  }));

  expect(
    blocking,
    `WCAG 2.1 AA audit failed on "${screenLabel}" with ${blocking.length} critical/serious violation(s):\n${JSON.stringify(summary, null, 2)}`,
  ).toEqual([]);
}
