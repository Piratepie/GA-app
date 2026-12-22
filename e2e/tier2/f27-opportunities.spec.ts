import {
  assertCanonicalError,
  createOpportunity,
  e2eEnv,
  expect,
  futureIso,
  loginViaCasUI,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 2 — F27: Opportunities Negative, Security & Validation', () => {
    test('T2-F27-01: Authorization boundaries — regular member, dashMgr, scrutineer, and unassigned additional manager get 403 @m4 @security @invariant', async ({
      clientAs,
    }) => {
      const runId = uniqueRunId('oneg1');
      const oppClient = await clientAs('oppMgr');
      const addlClient = await clientAs('delegateIT');

      const o1 = await createOpportunity(oppClient, {
        name: `O1 ${runId}`,
        content: '<p>O1</p>',
        contactEmail: 'elections@esn.test',
        additionalManagersIds: [PERSONAS.delegateIT.id],
      });
      const o2 = await createOpportunity(oppClient, {
        name: `O2 ${runId}`,
        content: '<p>O2</p>',
        contactEmail: 'elections@esn.test',
        additionalManagersIds: [],
      });

      try {
        for (const role of ['delegateNL', 'dashboardMgr', 'scrutineer'] as const) {
          const client = await clientAs(role);
          expect(
            (
              await client.post('/api/v1/opportunities', {
                name: 'No',
                content: '<p>No</p>',
                contactEmail: 'a@b.test',
              })
            ).status,
          ).toBe(403);
          expect((await client.delete(`/api/v1/opportunities/${o1.id}`)).status).toBe(403);
        }

        // Additional manager cannot create new opportunities or mutate unassigned O2
        expect(
          (
            await addlClient.post('/api/v1/opportunities', {
              name: 'New',
              content: '<p>X</p>',
              contactEmail: 'a@b.test',
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await addlClient.put(`/api/v1/opportunities/${o2.id}`, {
              name: 'Hack',
              content: '<p>X</p>',
              contactEmail: 'a@b.test',
            })
          ).status,
        ).toBe(403);
        expect((await addlClient.post(`/api/v1/opportunities/${o2.id}/close`)).status).toBe(403);
        expect((await addlClient.delete(`/api/v1/opportunities/${o2.id}`)).status).toBe(403);
      } finally {
        await oppClient.delete(`/api/v1/opportunities/${o1.id}`);
        await oppClient.delete(`/api/v1/opportunities/${o2.id}`);
      }
    });

    test('T2-F27-02: Draft and future-scheduled opportunity visibility isolation @m4 @security', async ({
      anonClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('oneg2');
      const oppClient = await clientAs('oppMgr');
      const delClient = await clientAs('delegateNL');

      const draft = await createOpportunity(oppClient, {
        name: `DraftOpp ${runId}`,
        content: '<p>Secret</p>',
        contactEmail: 'elections@esn.test',
        publishedSince: null,
      });
      const future = await createOpportunity(oppClient, {
        name: `FutureOpp ${runId}`,
        content: '<p>Later</p>',
        contactEmail: 'elections@esn.test',
        publishedSince: futureIso(4_320),
      });

      try {
        expect((await anonClient.get('/api/v1/opportunities')).status).toBe(401);
        expect([403, 404]).toContain(
          (await delClient.get(`/api/v1/opportunities/${draft.id}`)).status,
        );
        expect([403, 404]).toContain(
          (await delClient.get(`/api/v1/opportunities/${future.id}`)).status,
        );
      } finally {
        await oppClient.delete(`/api/v1/opportunities/${draft.id}`);
        await oppClient.delete(`/api/v1/opportunities/${future.id}`);
      }
    });

    test('T2-F27-03: Validation boundaries on Opportunity payload return 400 @m4', async ({
      clientAs,
    }) => {
      const oppClient = await clientAs('oppMgr');

      expect(
        (
          await oppClient.post('/api/v1/opportunities', {
            name: '',
            content: '<p>Body</p>',
            contactEmail: 'a@esn.test',
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await oppClient.post('/api/v1/opportunities', {
            name: 'Bad Email',
            content: '<p>Body</p>',
            contactEmail: 'not-an-email',
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await oppClient.post('/api/v1/opportunities', {
            name: 'Dup Expected',
            content: '<p>Body</p>',
            contactEmail: 'a@esn.test',
            expectedAttachments: [
              { name: 'CV', required: true, sortOrder: 0 },
              { name: 'CV', required: false, sortOrder: 1 },
            ],
          })
        ).status,
      ).toBe(400);

      expect((await oppClient.get('/api/v1/opportunities?archivedFromYear=notayear')).status).toBe(
        400,
      );
    });

    test('T2-F27-04: XSS / HTML sanitization on Opportunity Tiptap content @m4 @security @ui', async ({
      browser,
      clientAs,
    }) => {
      const runId = uniqueRunId('oxss');
      const oppClient = await clientAs('oppMgr');
      const opp = await createOpportunity(oppClient, {
        name: `XssOpp ${runId}`,
        content:
          '<p>Apply now</p><script>window.__oppXss=1</script><img src=x onerror="window.__oppXss=2"><a href="javascript:alert(1)">Link</a>',
        contactEmail: 'elections@esn.test',
        publishedSince: new Date().toISOString(),
      });

      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await loginViaCasUI(page, PERSONAS.delegateNL.id);
        await page.goto(`${e2eEnv.baseUrl}/opportunities/${opp.id}`);
        await expect(page.getByText('Apply now')).toBeVisible();
        expect(
          await page.evaluate(() => (window as unknown as Record<string, unknown>).__oppXss),
        ).toBeUndefined();
      } finally {
        await ctx.close();
        await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
      }
    });

    test('T2-F27-05: Opportunity public attachment size (> 50 MB) and disallowed MIME rejected @m4 @security', async ({
      clientAs,
    }) => {
      const oppClient = await clientAs('oppMgr');
      const bigBuf = Buffer.alloc(51 * 1024 * 1024, 0x20);
      bigBuf.write('%PDF-1.4\n', 0, 'ascii');

      const bigRes = await oppClient.uploadMultipart('/api/v1/media/attachments', {
        kind: 'PUBLIC_ATTACHMENT',
        file: { name: 'huge.pdf', mimeType: 'application/pdf', buffer: bigBuf },
      });
      expect(bigRes.status).toBe(413);
      assertCanonicalError(bigRes);

      const badMime = await oppClient.uploadMultipart('/api/v1/media/attachments', {
        kind: 'PUBLIC_ATTACHMENT',
        file: { name: 'bad.sh', mimeType: 'application/x-sh', buffer: Buffer.from('#!/bin/sh\n') },
      });
      expect(badMime.status).toBe(400);
      assertCanonicalError(badMime);
    });

    test('T2-F27-06: ModuleRegistry toggle hideOpportunities=true disables /api/v1/opportunities with 404 MODULE_DISABLED @m4 @security', async ({
      adminClient,
      clientAs,
    }) => {
      await withConfigBackup(adminClient, async () => {
        expect((await patchConfig(adminClient, { hideOpportunities: true })).status).toBe(200);
        const oppClient = await clientAs('oppMgr');
        const res = await oppClient.get('/api/v1/opportunities');
        expect(res.status).toBe(404);
        expect(assertCanonicalError(res).error.code).toBe('MODULE_DISABLED');
      });
    });
  });
