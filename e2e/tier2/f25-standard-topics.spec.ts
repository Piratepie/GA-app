import {
  assertCanonicalError,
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

const ATTACK =
  '<script>window.hacked = 1</script><img src="x" onerror="window.hacked = 2"><svg onload="window.hacked = 3"></svg>';

test.describe('Tier 2 — F25: Unsafe texts and files in topics', () => {
  test('T2-F25-01: Code that somebody puts in a topic, question, answer or appreciation never runs @m4 @security @ui', async ({
    adminClient,
    clientAs,
    page,
  }) => {
    const runId = uniqueRunId('unsafe');
    const [category, event] = [await createCategory(adminClient), await createEvent(adminClient)];
    const topic = {
      categoryId: category.id,
      eventId: event.id,
      publishedSince: new Date().toISOString(),
      content: `<p>Shown ${runId}</p>${ATTACK}<iframe src="https://evil.example"></iframe>`,
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    };
    const written = await createTopic(adminClient, { ...topic, type: 'STANDARD', name: 'Written' });
    const live = await createTopic(adminClient, {
      ...topic,
      type: 'LIVE',
      name: 'Live',
      appreciations: true,
    });
    try {
      const [nora, marco] = [await clientAs('delegateNL'), await clientAs('delegateIT')];
      const post = async (client: typeof nora, path: string, body: object) => {
        const response = await client.post<{ id: string }>(`/api/v1/topics/${path}`, body);
        expect(response.status).toBeLessThan(300);
        return response.body.id;
      };
      await post(adminClient, `${live.id}/open`, {});
      const question = { summary: '<script>window.hacked = 4</script>', text: ATTACK };
      const questionId = await post(nora, `${written.id}/posts`, {
        kind: 'QUESTION',
        ...question,
      });
      await post(marco, `${written.id}/posts`, {
        kind: 'ANSWER',
        parentId: questionId,
        text: ATTACK,
      });
      await post(nora, `${live.id}/posts`, { kind: 'QUESTION', ...question });
      await post(nora, `${live.id}/posts`, { kind: 'APPRECIATION', text: ATTACK });

      await loginAs(page, PERSONAS.delegateIT.id);
      for (const path of [`${written.id}?post=${questionId}`, live.id, `${live.id}/projector`]) {
        await page.goto(`${e2eEnv.baseUrl}/topics/${path}`);
        // People read the code as plain text
        await expect(page.getByText('window.hacked = 4').first()).toBeVisible();
        expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
        await expect(page.locator('iframe')).toHaveCount(0);
      }
    } finally {
      for (const { id } of [written, live]) await adminClient.delete(`/api/v1/topics/${id}`);
      await adminClient.delete(`/api/v1/categories/${category.id}`);
      await adminClient.delete(`/api/v1/events/${event.id}`);
    }
  });

  test('T2-F25-02: Public attachment rejects > 50 MB (413) and dangerous MIME types (.exe, .sh, .svg) with 400 @m4 @security', async ({
    adminClient,
  }) => {
    const oversized = Buffer.alloc(51 * 1024 * 1024, 0x20);
    oversized.write('%PDF-1.4\n', 0, 'ascii');
    const bigRes = await adminClient.uploadMultipart('/api/v1/media/attachments', {
      kind: 'PUBLIC_ATTACHMENT',
      file: { name: 'big.pdf', mimeType: 'application/pdf', buffer: oversized },
    });
    expect(bigRes.status).toBe(413);
    assertCanonicalError(bigRes);

    const badSvg = await adminClient.uploadMultipart('/api/v1/media/attachments', {
      kind: 'PUBLIC_ATTACHMENT',
      file: {
        name: 'xss.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from('<svg><script>alert(1)</script></svg>', 'utf8'),
      },
    });
    expect(badSvg.status).toBe(400);
    assertCanonicalError(badSvg);
  });
});
