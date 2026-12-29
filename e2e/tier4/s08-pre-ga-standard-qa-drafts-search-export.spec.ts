import {
  assertWcagAA,
  attachZeroThirdPartyGuard,
  createCategory,
  createEvent,
  createPdfBuffer,
  createTopic,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  parseXlsxBuffer,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 4 — S08: Pre-GA Candidate Written Q&A, Drafts, Search, Related Topics & Export', () => {
  test('S08: Multi-persona Standard Q&A journey with drafts, emails, upvotes/claps, and .xlsx export @m4 @a11y @zero-3p @mailpit @excel', async ({
    adminClient,
    browser,
    clientAs,
    mailpit,
  }) => {
    const runId = uniqueRunId('s08');
    const nlClient = await clientAs('delegateNL');
    const candClient = await clientAs('delegateIT');

    const cat = await createCategory(adminClient, `S08Cat ${runId}`);
    const evt = await createEvent(adminClient, `S08Evt ${runId}`);
    const pdfUp = await adminClient.uploadMultipart<{ id: string }>('/api/v1/media/attachments', {
      kind: 'PUBLIC_ATTACHMENT',
      file: {
        name: 'manifesto.pdf',
        mimeType: 'application/pdf',
        buffer: createPdfBuffer('Manifesto'),
      },
    });
    expect(pdfUp.status).toBe(201);

    const t1 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Candidate Manifesto ${runId}`,
      content: '<h2>Vision</h2><p>Budget transparency</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
      attachments: [{ mediaFileId: pdfUp.body.id, label: 'Manifesto' }],
    });
    const t2 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `Related Strategy ${runId}`,
      content: '<p>Strategy</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    await adminClient.post(`/api/v1/topics/${t1.id}/related/${t2.id}`);

    const nlCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const nlPage = await nlCtx.newPage();
    const nlGuard = attachZeroThirdPartyGuard(nlPage);

    try {
      await loginAs(nlPage, PERSONAS.delegateNL.id);
      await nlPage.goto(`${e2eEnv.baseUrl}/topics`);
      await assertWcagAA(nlPage, 'S08 Topics List Mobile');
      expect(
        await nlPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);

      await nlPage.goto(`${e2eEnv.baseUrl}/topics/${t1.id}/standard`);
      // On a phone the text and the links of a topic are one tap away.
      await nlPage.getByRole('button', { name: 'Details' }).click();
      await expect(nlPage.getByText(`Related Strategy ${runId}`)).toBeVisible();
      await assertWcagAA(nlPage, 'S08 Standard Topic Mobile');

      // Save draft, submit question, verify notify-new-question email
      const draft = await nlClient.post<{ id: string }>('/api/v1/drafts', {
        type: 'QUESTION',
        refId: t1.id,
        summary: `Budget question ${runId}`,
        text: 'What are the Q3 estimates?',
      });
      expect(draft.status).toBe(201);

      const tQ = new Date();
      const q = await nlClient.post<{ id: string }>(`/api/v1/topics/${t1.id}/questions`, {
        summary: `Budget question ${runId}`,
        text: 'What are the Q3 estimates?',
      });
      expect(q.status).toBe(201);
      await nlClient.delete(`/api/v1/drafts/${draft.body.id}`);
      await mailpit.waitForEmail({
        to: PERSONAS.delegateIT.email,
        bodyContains: `Budget question ${runId}`,
        receivedAfter: tQ,
      });

      // Candidate answers -> verify notify-new-answer
      const tA = new Date();
      const a = await candClient.post<{ id: string }>(
        `/api/v1/topics/${t1.id}/questions/${q.body.id}/answers`,
        {
          text: `Detailed budget answer ${runId}`,
        },
      );
      expect(a.status).toBe(201);
      await mailpit.waitForEmail({
        to: PERSONAS.delegateNL.email,
        bodyContains: `Budget question ${runId}`,
        receivedAfter: tA,
      });

      await nlClient.post(`/api/v1/topics/${t1.id}/questions/${q.body.id}/upvotes`);
      await nlClient.post(
        `/api/v1/topics/${t1.id}/questions/${q.body.id}/answers/${a.body.id}/claps`,
      );

      const exp = await adminClient.downloadBinary(`/api/v1/topics/${t1.id}/export`);
      expect(exp.status).toBe(200);
      const wb = await parseXlsxBuffer(exp.buffer);
      expect(JSON.stringify(wb.sheets)).toContain(`Budget question ${runId}`);
      expect(JSON.stringify(wb.sheets)).toContain(`Detailed budget answer ${runId}`);

      nlGuard.assertNoThirdPartyRequests();
    } finally {
      nlGuard.detach();
      await nlCtx.close();
      await adminClient.delete(`/api/v1/topics/${t1.id}`);
      await adminClient.delete(`/api/v1/topics/${t2.id}`);
      await adminClient.delete(`/api/v1/categories/${cat.id}`);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });
});
