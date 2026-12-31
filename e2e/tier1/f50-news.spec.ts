import {
  assertWcagAA,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F50: News', () => {
  test('T1-F50-01: An article goes from draft to pinned news that a member reads on a phone @m6 @ui @a11y', async ({
    browser,
    clientAs,
  }) => {
    const name = `Host city ${uniqueRunId('news')}`;
    const client = await clientAs('dashboardMgr');
    const editorContext = await browser.newContext();
    const memberContext = await browser.newContext({
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
    });
    const editor = await editorContext.newPage();
    const member = await memberContext.newPage();
    try {
      await loginAs(editor, PERSONAS.dashboardMgr.id);
      await editor.goto(`${e2eEnv.baseUrl}/news`);
      await editor.getByRole('link', { name: 'Write an article' }).click();
      await editor.getByLabel('Title').fill(name);
      await editor.getByLabel('In short').fill('The next assembly has a home.');
      await editor.getByRole('textbox', { name: 'Full text' }).fill('We will meet in Ljubljana.');
      await editor.getByLabel('Written by').fill('GA Team');
      // The title of the window stays in sight above the last field
      await editor.getByLabel('Email everybody at').scrollIntoViewIfNeeded();
      await expect(editor.getByRole('heading', { name: 'Write an article' })).toBeInViewport({
        ratio: 1,
      });
      // Nothing is public before somebody chooses that
      await expect(editor.getByLabel('Visibility')).toHaveValue('draft');
      await editor.getByRole('switch', { name: 'Keep at the top of the news' }).click();
      await assertWcagAA(editor, 'Article form');
      await editor.getByRole('button', { name: 'Create' }).click();
      await expect(editor.getByRole('heading', { level: 1, name })).toBeVisible();
      const article = editor.getByRole('dialog', { name });
      await expect(article.getByText('Draft', { exact: true })).toBeVisible();

      await loginAs(member, PERSONAS.delegateNL.id);
      await member.goto(`${e2eEnv.baseUrl}/news`);
      await expect(member.getByRole('heading', { level: 1, name: 'News' })).toBeVisible();
      await expect(member.getByRole('link', { name })).toHaveCount(0);
      await expect(member.getByRole('link', { name: 'Write an article' })).toHaveCount(0);

      await article.getByRole('link', { name: 'Edit' }).click();
      await editor.getByLabel('Visibility').selectOption('Published');
      await editor.getByRole('button', { name: 'Save changes' }).click();
      // Saving leads back to the article, and closing that to the news
      await expect(article.getByText('Pinned')).toBeVisible();
      await expect(article.getByText('Draft', { exact: true })).toHaveCount(0);

      // A copy has the same text, but nobody can read it yet
      await article.getByRole('button', { name: 'More actions' }).click();
      await article.getByRole('link', { name: 'Duplicate' }).click();
      await expect(editor.getByLabel('Title')).toHaveValue(`${name} (copy)`);
      await expect(editor.getByLabel('In short')).toHaveValue('The next assembly has a home.');
      await expect(editor.getByLabel('Visibility')).toHaveValue('draft');
      await expect(
        editor.getByRole('switch', { name: 'Keep at the top of the news' }),
      ).not.toBeChecked();
      await editor.getByRole('button', { name: 'Cancel' }).click();
      await expect(article.getByText('Pinned')).toBeVisible();
      await article.getByRole('button', { name: 'More actions' }).click();
      await article.getByRole('link', { name: 'Duplicate' }).click();
      await editor.getByRole('button', { name: 'Create' }).click();
      const copy = editor.getByRole('dialog', { name: `${name} (copy)` });
      await expect(copy.getByText('We will meet in Ljubljana.')).toBeVisible();
      await expect(copy.getByText('Draft', { exact: true })).toBeVisible();
      // Closing it leads back to the article it was made from, and closing that to the news
      await copy.getByRole('button', { name: 'Close dialog' }).click();
      await expect(copy).toHaveCount(0);
      await expect(article.getByText('Pinned')).toBeVisible();
      await article.getByRole('button', { name: 'Close dialog' }).click();
      await expect(editor).toHaveURL(`${e2eEnv.baseUrl}/news`);
      await expect(editor.getByRole('link', { name })).toHaveCount(2);

      await member.goto(`${e2eEnv.baseUrl}/dashboard`);
      // An article opens above the page where somebody chose it
      await member.getByRole('link', { name }).click();
      const reader = member.getByRole('dialog', { name });
      await expect(reader.getByText('We will meet in Ljubljana.')).toBeVisible();
      await expect(member).toHaveURL(/\/news\/.+/);
      await reader.getByRole('button', { name: 'Close dialog' }).click();
      await expect(member).toHaveURL(`${e2eEnv.baseUrl}/dashboard`);
      await member.getByRole('link', { name: 'All news' }).click();
      const line = member.getByRole('listitem').filter({ hasText: name });
      await expect(line.getByText('The next assembly has a home.')).toBeVisible();
      await expect(line.getByText('GA Team')).toBeVisible();
      await expect(member.getByLabel('Search')).toHaveCount(0);
      await member.getByRole('link', { name: 'Search all news' }).click();
      await member.getByLabel('Search').fill('no such article');
      await expect(member.getByText('No items found.')).toBeVisible();
      await member.getByLabel('Search').fill('ljubljana');
      await expect(member).toHaveURL(/search=ljubljana/);
      await assertWcagAA(member, 'Search all news on a phone');
      // A link from when the search was on the news screen itself
      await member.goto(`${e2eEnv.baseUrl}/news?search=ljubljana`);
      await expect(member).toHaveURL(`${e2eEnv.baseUrl}/news/search?search=ljubljana`);
      await member.getByRole('link', { name }).click();
      await expect(reader.getByText('We will meet in Ljubljana.')).toBeVisible();
      await expect(reader.getByText(/, GA Team/)).toBeVisible();
      await assertWcagAA(member, 'Article on a phone');
      expect(
        await member.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);

      // Links in e-mails from before the news section still work
      const { pathname } = new URL(member.url());
      await member.goto(`${e2eEnv.baseUrl}${pathname.replace('/news/', '/communications/')}`);
      await expect(member).toHaveURL(new RegExp(`${pathname}$`));
      // A link from outside has the news behind it
      await reader.getByRole('button', { name: 'Close dialog' }).click();
      await expect(member).toHaveURL(`${e2eEnv.baseUrl}/news`);
    } finally {
      await editorContext.close();
      await memberContext.close();
      const { body } = await client.get<{ communications: { id: string; name: string }[] }>(
        `/api/v1/communications?search=${encodeURIComponent(name)}`,
      );
      for (const article of body.communications.filter((item) => item.name.startsWith(name))) {
        await client.delete(`/api/v1/communications/${article.id}`);
      }
    }
  });
});
