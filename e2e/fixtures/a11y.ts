import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

export async function assertWcagAA(page: Page, screenLabel: string): Promise<void> {
  await page.waitForLoadState('domcontentloaded');
  // Halfway through a transition the contrast is not what people get to read. A window that just
  // opened starts its transition in the next frame, so look again until nothing moves any more.
  await page.waitForFunction(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const moving = document
      .getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
      .filter((animation) => animation.playState === 'running');
    await Promise.allSettled(moving.map((animation) => animation.finished));
    return moving.length === 0;
  });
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
