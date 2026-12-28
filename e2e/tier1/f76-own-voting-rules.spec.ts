import {
  assertWcagAA,
  createEvent,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe('Tier 1 — F76: Voting rules of another organisation', () => {
  test('T1-F76-01: An administrator changes how the voting weights are shared @m6 @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const event = await createEvent(adminClient, uniqueRunId('Own weights GA'));
    await adminClient.put(`/api/v1/events/${event.id}`, {
      name: event.name,
      startsOn: futureIso(20 * 24 * 60).slice(0, 10),
    });
    try {
      await withConfigBackup(adminClient, async () => {
        await loginAs(page, PERSONAS.admin.id);
        await page.goto(`${e2eEnv.baseUrl}/configurations?tab=assembly`);
        const share = page.getByLabel('Part of all votes that is shared equally');
        await expect(share).toHaveValue('1');
        await share.fill('3');
        await page
          .getByRole('group', { name: 'Voting weights' })
          .getByLabel('Divided by')
          .fill('4');
        await page.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByText('Settings saved.')).toBeVisible();
        await assertWcagAA(page, 'Assembly rules');

        await page.goto(`${e2eEnv.baseUrl}/voting/weights?event=${event.id}`);
        await expect(page.getByText('Of all votes, 3/4 is shared equally')).toBeVisible();
      });
    } finally {
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });
});
