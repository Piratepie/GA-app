import type { OpportunityDto } from '../fixtures/index.js';
import {
  assertWcagAA,
  createOpportunity,
  createPdfBuffer,
  e2eEnv,
  expect,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F27: Opportunities CRUD & Lifecycle', () => {
  test('T1-F27-01: Global Opportunities Manager creates Opportunity with Tiptap, public PDF, and expectedAttachments @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('opp1');
    const oppClient = await clientAs('oppMgr');
    const delClient = await clientAs('delegateNL');

    const pdf = createPdfBuffer(`Opp Brief ${runId}`);
    const upload = await oppClient.uploadMultipart<{ id: string; url: string }>(
      '/api/v1/media/attachments',
      {
        kind: 'PUBLIC_ATTACHMENT',
        file: { name: 'call-brief.pdf', mimeType: 'application/pdf', buffer: pdf },
      },
    );
    expect(upload.status).toBe(201);

    const opp = await createOpportunity(oppClient, {
      name: `Board Candidate Call ${runId}`,
      content: '<h2>Call</h2><p>Apply now</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
      attachments: [{ mediaFileId: upload.body.id, label: 'Call Brief' }],
      expectedAttachments: [
        { name: 'CV', required: true, sortOrder: 0 },
        { name: 'Motivation Letter', required: false, sortOrder: 1 },
      ],
      additionalManagersIds: [PERSONAS.delegateIT.id],
    });

    try {
      expect(opp.yearOfCreation).toBe(new Date().getUTCFullYear());
      const view = await delClient.get<OpportunityDto>(`/api/v1/opportunities/${opp.id}`);
      expect(view.status).toBe(200);
      expect(view.body.contactEmail).toBe('elections@esn.test');

      const dl = await delClient.downloadBinary(upload.body.url);
      expect(dl.status).toBe(200);
      expect(dl.buffer.equals(pdf)).toBe(true);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F27-02: Per-opportunity Additional Manager can view draft, edit, close, open, archive, and unarchive @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('opp2');
    const oppClient = await clientAs('oppMgr');
    const addlClient = await clientAs('delegateIT');

    const opp = await createOpportunity(oppClient, {
      name: `AddlMgr ${runId}`,
      content: '<p>Draft</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: null,
      additionalManagersIds: [PERSONAS.delegateIT.id],
    });

    try {
      expect((await addlClient.get(`/api/v1/opportunities/${opp.id}`)).status).toBe(200);
      expect(
        (
          await addlClient.put(`/api/v1/opportunities/${opp.id}`, {
            name: `AddlEdited ${runId}`,
            content: '<p>Updated</p>',
            contactEmail: 'elections@esn.test',
          })
        ).status,
      ).toBe(200);
      expect((await addlClient.post(`/api/v1/opportunities/${opp.id}/close`)).status).toBe(200);
      expect((await addlClient.post(`/api/v1/opportunities/${opp.id}/open`)).status).toBe(200);
      expect((await addlClient.post(`/api/v1/opportunities/${opp.id}/archive`)).status).toBe(200);
      expect((await addlClient.post(`/api/v1/opportunities/${opp.id}/unarchive`)).status).toBe(200);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F27-03: Opportunity lifecycle — archive by year, unarchive, duplicate, and delete @m4', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('opp3');
    const oppClient = await clientAs('oppMgr');
    const year = new Date().getUTCFullYear();

    const opp = await createOpportunity(oppClient, {
      name: `LifeOpp ${runId}`,
      content: '<p>Body</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
    });

    let dupId: string | undefined;
    try {
      const arch = await oppClient.post<OpportunityDto>(`/api/v1/opportunities/${opp.id}/archive`);
      expect(arch.status).toBe(200);
      expect(arch.body.archivedAt).not.toBeNull();
      expect(arch.body.closedAt).not.toBeNull();

      const active = await oppClient.get<{ opportunities: OpportunityDto[] }>(
        '/api/v1/opportunities',
      );
      expect(active.body.opportunities.some((o) => o.id === opp.id)).toBe(false);

      const byYear = await oppClient.get<{ opportunities: OpportunityDto[] }>(
        `/api/v1/opportunities?archivedFromYear=${year}`,
      );
      expect(byYear.body.opportunities.some((o) => o.id === opp.id)).toBe(true);

      expect((await oppClient.post(`/api/v1/opportunities/${opp.id}/unarchive`)).status).toBe(200);

      const dup = await oppClient.post<OpportunityDto>(`/api/v1/opportunities/${opp.id}/duplicate`);
      expect(dup.status).toBe(201);
      dupId = dup.body.id;
      expect(dup.body.publishedSince).toBeNull();
      expect(dup.body.numOfApplications ?? 0).toBe(0);

      expect([200, 204]).toContain(
        (await oppClient.delete(`/api/v1/opportunities/${dupId}`)).status,
      );
      dupId = undefined;
    } finally {
      if (dupId) await oppClient.delete(`/api/v1/opportunities/${dupId}`);
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F27-04: willCloseAt request-time enforcement and POST /open clears past willCloseAt (Bug #22 + Invariant #7) @m4 @bug-fix @invariant', async ({
    clientAs,
  }) => {
    const runId = uniqueRunId('opp22');
    const oppClient = await clientAs('oppMgr');
    const delClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `AutoCloseOpp ${runId}`,
      content: '<p>Body</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: new Date().toISOString(),
      willCloseAt: new Date(Date.now() + 2_500).toISOString(),
    });

    try {
      await new Promise((r) => setTimeout(r, 3_200));

      const blocked = await delClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
        motivation: 'Too late',
      });
      expect(blocked.status).toBe(403);

      const reopened = await oppClient.post<OpportunityDto>(`/api/v1/opportunities/${opp.id}/open`);
      expect(reopened.status).toBe(200);
      expect(reopened.body.closedAt).toBeNull();
      expect(reopened.body.willCloseAt).toBeNull();

      const applied = await delClient.post(`/api/v1/opportunities/${opp.id}/applications`, {
        motivation: `Applied after reopen ${runId}`,
      });
      expect(applied.status).toBe(201);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F27-05: Admin has full parity over draft Opportunities created by Opportunities Manager @m4', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('oppparity');
    const oppClient = await clientAs('oppMgr');
    const delClient = await clientAs('delegateNL');

    const opp = await createOpportunity(oppClient, {
      name: `DraftParity ${runId}`,
      content: '<p>Secret draft</p>',
      contactEmail: 'elections@esn.test',
      publishedSince: null,
    });

    try {
      expect((await adminClient.get(`/api/v1/opportunities/${opp.id}`)).status).toBe(200);
      expect([403, 404]).toContain((await delClient.get(`/api/v1/opportunities/${opp.id}`)).status);

      expect(
        (
          await adminClient.put(`/api/v1/opportunities/${opp.id}`, {
            name: opp.name,
            content: opp.content,
            contactEmail: 'elections@esn.test',
            publishedSince: new Date().toISOString(),
          })
        ).status,
      ).toBe(200);
      expect((await delClient.get(`/api/v1/opportunities/${opp.id}`)).status).toBe(200);
    } finally {
      await adminClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F27-06: Opportunities list UI search filters accurately and passes WCAG 2.1 AA @m4 @ui @a11y', async ({
    browser,
    clientAs,
  }) => {
    const runId = uniqueRunId('oppui');
    const oppClient = await clientAs('oppMgr');
    const opp = await createOpportunity(oppClient, {
      name: `Audit Committee Call ${runId}`,
      content: '<p>Audit</p>',
      contactEmail: 'audit@esn.test',
      publishedSince: new Date().toISOString(),
    });

    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.delegateNL.id);
      await page.goto(`${e2eEnv.baseUrl}/opportunities`);
      await expect(page.getByText(`Audit Committee Call ${runId}`)).toBeVisible();
      await assertWcagAA(page, 'Opportunities List');
    } finally {
      await context.close();
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F27-07: The call shows its deadline with the time zone, and what to hand in, before somebody applies @m4 @ui @a11y', async ({
    browser,
    clientAs,
  }) => {
    const oppClient = await clientAs('oppMgr');
    const opp = await createOpportunity(oppClient, {
      name: `Organising Committee ${uniqueRunId('oppcall')}`,
      content: '<p>Dear network</p>',
      contactEmail: 'oc@esn.test',
      publishedSince: new Date().toISOString(),
      willCloseAt: '2099-01-13T22:59:00.000Z',
      expectedAttachments: [
        { name: 'Application form', required: true, sortOrder: 0 },
        { name: 'Support letter', required: false, sortOrder: 1 },
      ],
    });

    // Far away from the time zone of the organisation
    const context = await browser.newContext({ timezoneId: 'Asia/Tokyo', locale: 'en-GB' });
    const page = await context.newPage();
    try {
      await loginAs(page, PERSONAS.oppMgr.id);
      await page.goto(`${e2eEnv.baseUrl}/opportunities/${opp.id}`);
      await expect(page.getByText(/13 January 2099.*23:59/)).toBeVisible();
      await expect(page.getByText('Time zone: Europe/Brussels')).toBeVisible();
      const items = page.getByRole('region', { name: 'What you hand in' }).getByRole('listitem');
      await expect(items).toHaveText([
        /motivation\s*Required/,
        /Application form\s*Required/,
        /Support letter\s*Optional/,
      ]);
      await assertWcagAA(page, 'Opportunity');

      // Somebody who edits it in another time zone sees what applicants will read
      await page.goto(`${e2eEnv.baseUrl}/opportunities/${opp.id}/edit`);
      await page.getByRole('tab', { name: 'Publishing' }).click();
      await expect(page.getByText(/13 January 2099.*23:59 \(Europe\/Brussels\)/)).toBeVisible();

      await oppClient.post(`/api/v1/opportunities/${opp.id}/close`);
      await page.goto(`${e2eEnv.baseUrl}/opportunities/${opp.id}`);
      await expect(page.getByText(/^Closed on/)).toBeVisible();
      await expect(page.getByText('Open until')).toHaveCount(0);
    } finally {
      await context.close();
      await oppClient.delete(`/api/v1/opportunities/${opp.id}`);
    }
  });

  test('T1-F27-08: The screen has only current calls, and searching finds an archived one @m4 @ui @a11y', async ({
    clientAs,
    page,
  }) => {
    const runId = uniqueRunId('oppsearch');
    const oppClient = await clientAs('oppMgr');
    const call = {
      content: '<p>Dear network</p>',
      contactEmail: 'oc@esn.test',
      publishedSince: new Date().toISOString(),
    };
    const current = await createOpportunity(oppClient, { ...call, name: `Current ${runId}` });
    const archived = await createOpportunity(oppClient, { ...call, name: `Archived ${runId}` });
    try {
      const response = await oppClient.post(`/api/v1/opportunities/${archived.id}/archive`);
      expect(response.status).toBe(200);

      await loginAs(page, PERSONAS.oppMgr.id);
      await page.goto(`${e2eEnv.baseUrl}/opportunities`);
      const main = page.getByRole('main');
      await expect(main.getByRole('link', { name: `Current ${runId}` })).toBeVisible();
      await expect(main.getByRole('link', { name: `Archived ${runId}` })).toHaveCount(0);
      await expect(page.getByLabel('Search')).toHaveCount(0);

      await main.getByRole('link', { name: 'Search all calls' }).click();
      await page.getByLabel('Search').fill(runId);
      await expect(main.getByRole('link', { name: `Current ${runId}` })).toBeVisible();
      await page.getByRole('button', { name: 'Filters' }).click();
      await page.getByLabel('Show').selectOption(String(new Date().getUTCFullYear()));
      await page.keyboard.press('Escape');
      await main.getByRole('link', { name: `Archived ${runId}` }).click();
      await expect(page.getByRole('heading', { name: `Archived ${runId}` })).toBeVisible();

      // A link from when the search was on the opportunities screen itself
      await page.goto(`${e2eEnv.baseUrl}/opportunities?search=${runId}`);
      await expect(page).toHaveURL(`${e2eEnv.baseUrl}/opportunities/search?search=${runId}`);
      await assertWcagAA(page, 'Search all calls');
    } finally {
      for (const { id } of [current, archived]) {
        await oppClient.delete(`/api/v1/opportunities/${id}`);
      }
    }
  });
});
