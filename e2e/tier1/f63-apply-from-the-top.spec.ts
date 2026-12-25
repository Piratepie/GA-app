import {
  assertWcagAA,
  createOpportunity,
  e2eEnv,
  expect,
  loginViaCasUI,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F63: Applying from the top of a long call', () => {
  test('T1-F63-01: Apply is on the first screen of a phone and brings the reader to the form @ui @wcag', async ({
    clientAs,
    page,
  }) => {
    const oppClient = await clientAs('oppMgr');
    const opp = await createOpportunity(oppClient, {
      name: `Audit team ${uniqueRunId('applytop')}`,
      content: '<p>What the team does.</p>'.repeat(40),
      contactEmail: 'audit@esn.test',
      publishedSince: new Date().toISOString(),
      willCloseAt: '2099-01-13T22:59:00.000Z',
      expectedAttachments: [],
    });
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await loginViaCasUI(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/opportunities/${opp.id}`);
      const apply = page.getByRole('button', { name: 'Apply', exact: true });
      await expect(apply.first()).toBeInViewport({ ratio: 1 });
      await apply.first().click();
      const heading = page.getByRole('heading', { name: 'Apply', exact: true });
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport();
      await expect(apply).toHaveCount(0);
      await assertWcagAA(page, 'Application form');
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });
});
