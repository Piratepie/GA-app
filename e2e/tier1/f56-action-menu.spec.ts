import {
  assertWcagAA,
  createCategory,
  createEvent,
  createTopic,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F56: Less used actions are in a menu', () => {
  test('T1-F56-01: On a phone, deleting a topic takes the menu and a confirmation @m6 @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const run = uniqueRunId('menu');
    const event = await createEvent(adminClient, run);
    const category = await createCategory(adminClient, run);
    const topic = await createTopic(adminClient, {
      type: 'STANDARD',
      subjects: [{ type: 'SECTION', name: 'ESN Leiden' }],
      name: run,
      content: '<p>Text</p>',
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
    });

    await page.setViewportSize({ width: 360, height: 740 });
    await loginAs(page, PERSONAS.admin.id);
    await page.goto(`${e2eEnv.baseUrl}/topics/${topic.id}/standard`);
    await expect(page.getByRole('link', { name: 'Edit', exact: true })).toBeVisible();
    const more = page.getByRole('button', { name: 'More actions: Manage topic' });
    const remove = page.getByRole('button', { name: 'Delete', exact: true });
    await expect(more).toBeVisible();
    await expect(remove).toHaveCount(0);

    await more.press('Enter');
    await expect(remove).toBeVisible();
    await expect(remove).toBeInViewport({ ratio: 1 });
    await assertWcagAA(page, 'Topic with an open menu');
    await page.keyboard.press('Escape');
    await expect(remove).toHaveCount(0);
    await expect(more).toBeFocused();

    await more.click();
    await remove.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(more).toBeFocused();

    await more.click();
    await remove.click();
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await page.waitForURL(/\/topics$/);
    expect((await adminClient.get(`/api/v1/topics/${topic.id}`)).status).toBe(404);
  });
});
