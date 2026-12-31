import {
  assertWcagAA,
  chooseInRow,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F43: Privacy and legal', () => {
  test('T1-F43-01: An administrator publishes a text, and people read it before signing in @m6 @ui', async ({
    browser,
  }) => {
    const title = `Privacy ${uniqueRunId('legal')}`;
    const adminContext = await browser.newContext();
    const visitorContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const admin = await adminContext.newPage();
      const visitor = await visitorContext.newPage();
      await loginAs(admin, PERSONAS.admin.id);

      await admin.goto(`${e2eEnv.baseUrl}/dashboard`);
      const menu = admin.getByRole('navigation', { name: 'Primary navigation' });
      await menu
        .getByRole('list', { name: 'Resources and records' })
        .getByRole('link', { name: 'Privacy and legal' })
        .click();
      await admin.getByRole('link', { name: 'New document' }).click();
      const newDocument = admin.getByRole('dialog', { name: 'New document' });
      await newDocument.getByLabel('Title').fill(title);
      await newDocument.getByRole('textbox', { name: 'Text' }).fill('We keep as little as we can.');
      await assertWcagAA(admin, 'legal form');
      await newDocument.getByRole('button', { name: 'Create' }).click();
      await expect(admin.getByRole('link', { name: title, exact: true })).toBeVisible();

      // A draft stays hidden from everybody else
      await visitor.goto(`${e2eEnv.baseUrl}/auth`);
      await visitor.getByRole('link', { name: 'Privacy and legal' }).click();
      await expect(
        visitor.getByRole('heading', { level: 1, name: 'Privacy and legal' }),
      ).toBeVisible();
      await expect(visitor.locator('.animate-pulse')).toHaveCount(0);
      await expect(visitor.getByRole('link', { name: title })).toHaveCount(0);
      await expect(visitor.getByRole('link', { name: 'New document' })).toHaveCount(0);

      await chooseInRow(admin, title, 'Edit');
      const editDocument = admin.getByRole('dialog');
      await editDocument.getByRole('switch', { name: 'Published' }).click();
      await editDocument.getByRole('button', { name: 'Save changes' }).click();
      await expect(
        admin.getByRole('heading', { level: 1, name: 'Privacy and legal' }),
      ).toBeVisible();

      await visitor.reload();
      await assertWcagAA(visitor, 'legal pages');
      await visitor.getByRole('link', { name: title }).click();
      await expect(visitor.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(visitor.getByText('We keep as little as we can.')).toBeVisible();
      await assertWcagAA(visitor, 'legal pages');

      await chooseInRow(admin, title, 'Delete');
      await admin.getByRole('button', { name: 'Delete', exact: true }).click();
      await expect(admin.getByRole('link', { name: title, exact: true })).toHaveCount(0);
    } finally {
      await adminContext.close();
      await visitorContext.close();
    }
  });
});
