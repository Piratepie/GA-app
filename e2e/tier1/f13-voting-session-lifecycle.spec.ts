import type { VotingSessionDto } from '../fixtures/index.js';
import {
  assertWcagAA,
  createEvent,
  createVotingSession,
  deleteVotingSession,
  e2eEnv,
  expect,
  futureIso,
  loginAs,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 1 — F13: Voting Session Lifecycle & Types', () => {
  test('T1-F13-01: Admin creates all 4 voting session types with weighted and unweighted flags @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vtypes');
    const specs: Array<{ type: VotingSessionDto['type']; isWeighted: boolean }> = [
      { type: 'FORM_PUBLIC', isWeighted: true },
      { type: 'FORM_SECRET', isWeighted: true },
      { type: 'IMMEDIATE', isWeighted: false },
      { type: 'ROLL_CALL', isWeighted: false },
    ];

    const createdIds: string[] = [];
    try {
      for (const spec of specs) {
        const res = await adminClient.post<VotingSessionDto>('/api/v1/voting-sessions', {
          name: `${spec.type} ${runId}`,
          description: `Session ${spec.type}`,
          type: spec.type,
          isWeighted: spec.isWeighted,
          scrutineers: [PERSONAS.scrutineer.id],
        });
        expect(res.status).toBe(201);
        expect(res.body.type).toBe(spec.type);
        expect(res.body.isWeighted).toBe(spec.isWeighted);
        expect(res.body.resultsPublished).toBe(false);
        expect(res.body.startsAt).toBeNull();
        expect(res.body.archivedAt).toBeNull();
        expect(res.body.scrutineers).toContain(PERSONAS.scrutineer.id);
        createdIds.push(res.body.id);

        const getRes = await adminClient.get<VotingSessionDto>(
          `/api/v1/voting-sessions/${res.body.id}`,
        );
        expect(getRes.status).toBe(200);
        expect(getRes.body.id).toBe(res.body.id);
      }
    } finally {
      for (const id of createdIds) {
        await deleteVotingSession(adminClient, id);
      }
    }
  });

  test('T1-F13-02: Draft session visible to Admin and assigned Scrutineer, hidden from delegates until published @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vdraft');
    const scrutClient = await clientAs('scrutineer');
    const delClient = await clientAs('delegateNL');

    const session = await createVotingSession(adminClient, {
      name: `Draft ${runId}`,
      description: 'Draft visibility',
      type: 'FORM_SECRET',
      isWeighted: false,
      publishedSince: null,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      const adminList = await adminClient.get<{ sessions: VotingSessionDto[] }>(
        '/api/v1/voting-sessions',
      );
      expect(adminList.status).toBe(200);
      expect(adminList.body.sessions.some((s) => s.id === session.id)).toBe(true);

      const scrutList = await scrutClient.get<{ sessions: VotingSessionDto[] }>(
        '/api/v1/voting-sessions',
      );
      expect(scrutList.status).toBe(200);
      expect(scrutList.body.sessions.some((s) => s.id === session.id)).toBe(true);

      const delDraftList = await delClient.get<{ sessions: VotingSessionDto[] }>(
        '/api/v1/voting-sessions',
      );
      expect(delDraftList.status).toBe(200);
      expect(delDraftList.body.sessions.some((s) => s.id === session.id)).toBe(false);

      const pubRes = await scrutClient.put<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
        {
          name: session.name,
          description: 'Now published',
          publishedSince: new Date().toISOString(),
        },
      );
      expect(pubRes.status).toBe(200);

      const delPubList = await delClient.get<{ sessions: VotingSessionDto[] }>(
        '/api/v1/voting-sessions',
      );
      expect(delPubList.status).toBe(200);
      expect(delPubList.body.sessions.some((s) => s.id === session.id)).toBe(true);
      expect((await delClient.get(`/api/v1/voting-sessions/${session.id}`)).status).toBe(200);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F13-03: Assigned Scrutineer edits unstarted session metadata and majorityRulesOverride @m2', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('vedit');
    const scrutClient = await clientAs('scrutineer');
    const session = await createVotingSession(adminClient, {
      name: `Edit ${runId}`,
      description: 'Initial',
      type: 'FORM_SECRET',
      isWeighted: true,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    try {
      const updateRes = await scrutClient.put<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}`,
        {
          name: `Updated ${runId}`,
          description: 'Updated description',
          majorityRulesOverride: {
            excludeAbstentions: false,
            simpleStrict: true,
            twoThirdsInclusive: true,
          },
        },
      );
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.name).toBe(`Updated ${runId}`);
    } finally {
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F13-04: Duplicate session clones metadata, ballots, options, and voter roll as fresh draft with zero votes @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vdup');
    const session = await createVotingSession(adminClient, {
      name: `Source ${runId}`,
      description: 'Clone source',
      type: 'FORM_SECRET',
      isWeighted: true,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    let cloneId: string | undefined;
    try {
      expect(
        (
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [
              { text: 'B1', majorityType: 'SIMPLE', options: ['Yes', 'No'] },
              { text: 'B2', majorityType: 'TWO_THIRDS', options: ['Approve', 'Reject'] },
            ],
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `NL-${runId}`,
                label: `ESN NL ${runId}`,
                weight: 5,
                holderUserId: PERSONAS.delegateNL.id,
              },
              {
                voterIdentifier: `IT-${runId}`,
                label: `ESN IT ${runId}`,
                weight: 3,
                holderUserId: PERSONAS.delegateIT.id,
              },
            ],
          })
        ).status,
      ).toBe(201);

      const dupRes = await adminClient.post<VotingSessionDto>(
        `/api/v1/voting-sessions/${session.id}/duplicate`,
      );
      expect(dupRes.status).toBe(201);
      cloneId = dupRes.body.id;
      expect(cloneId).not.toBe(session.id);

      const clone = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${cloneId}`);
      expect(clone.status).toBe(200);
      expect(clone.body.type).toBe('FORM_SECRET');
      expect(clone.body.isWeighted).toBe(true);
      expect(clone.body.startsAt).toBeNull();
      expect(clone.body.endsAt).toBeNull();
      expect(clone.body.publishedSince).toBeNull();
      expect(clone.body.resultsPublished).toBe(false);
      expect(clone.body.ballots?.length).toBe(2);
      expect(clone.body.tickets?.every((t) => t.votedAt === null)).toBe(true);
    } finally {
      if (cloneId) await deleteVotingSession(adminClient, cloneId);
      await deleteVotingSession(adminClient, session.id);
    }
  });

  test('T1-F13-05: Archive, unarchive, ?archived=true filter, and delete voting session lifecycle @m2', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('varch');
    const session = await createVotingSession(adminClient, {
      name: `Archive ${runId}`,
      description: 'Lifecycle',
      type: 'FORM_SECRET',
      isWeighted: false,
      scrutineers: [PERSONAS.scrutineer.id],
    });

    const archRes = await adminClient.post<VotingSessionDto>(
      `/api/v1/voting-sessions/${session.id}/archive`,
    );
    expect(archRes.status).toBe(200);
    expect(archRes.body.archivedAt).not.toBeNull();

    const active = await adminClient.get<{ sessions: VotingSessionDto[] }>(
      '/api/v1/voting-sessions',
    );
    expect(active.body.sessions.some((s) => s.id === session.id)).toBe(false);

    const archived = await adminClient.get<{ sessions: VotingSessionDto[] }>(
      '/api/v1/voting-sessions?archived=true',
    );
    expect(archived.body.sessions.some((s) => s.id === session.id)).toBe(true);

    const unarchRes = await adminClient.post<VotingSessionDto>(
      `/api/v1/voting-sessions/${session.id}/unarchive`,
    );
    expect(unarchRes.status).toBe(200);
    expect(unarchRes.body.archivedAt).toBeNull();

    const delRes = await adminClient.delete(`/api/v1/voting-sessions/${session.id}`);
    expect([200, 204]).toContain(delRes.status);
    expect((await adminClient.get(`/api/v1/voting-sessions/${session.id}`)).status).toBe(404);
  });

  test('T1-F13-06: Filtering GET /api/v1/voting-sessions?eventId= returns only attached sessions (Bug #20) @m2 @bug-fix', async ({
    adminClient,
  }) => {
    const runId = uniqueRunId('vevt');
    const evt = await createEvent(adminClient, `VoteEvt ${runId}`);
    const sWithEvt = await createVotingSession(adminClient, {
      name: `WithEvt ${runId}`,
      description: 'Attached',
      type: 'FORM_SECRET',
      isWeighted: false,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
    });
    const sNullEvt = await createVotingSession(adminClient, {
      name: `NullEvt ${runId}`,
      description: 'No event',
      type: 'FORM_SECRET',
      isWeighted: false,
      eventId: null,
      publishedSince: new Date().toISOString(),
    });

    try {
      const filtered = await adminClient.get<{ sessions: VotingSessionDto[] }>(
        `/api/v1/voting-sessions?eventId=${encodeURIComponent(evt.id)}`,
      );
      expect(filtered.status).toBe(200);
      expect(filtered.body.sessions.some((s) => s.id === sWithEvt.id)).toBe(true);
      expect(filtered.body.sessions.some((s) => s.id === sNullEvt.id)).toBe(false);
    } finally {
      await deleteVotingSession(adminClient, sWithEvt.id);
      await deleteVotingSession(adminClient, sNullEvt.id);
      await adminClient.delete(`/api/v1/events/${evt.id}`);
    }
  });

  test('T1-F13-07: A vote that was held is only deleted after an extra step @m2 @ui @wcag', async ({
    adminClient,
    page,
  }) => {
    const { id } = await createVotingSession(adminClient, {
      name: uniqueRunId('Held'),
      type: 'FORM_SECRET',
      publishedSince: new Date().toISOString(),
    });
    const path = `/api/v1/voting-sessions/${id}`;
    const openMenu = () => page.getByRole('button', { name: 'More actions' }).click();
    const deleteItem = page.getByRole('button', { name: 'Delete', exact: true });
    try {
      await adminClient.put(`${path}/ballots`, {
        ballots: [{ text: 'Approve?', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
      });
      await adminClient.post(`${path}/voters`, {
        voters: [{ voterIdentifier: 'NL', label: 'ESN Netherlands', weight: 1 }],
      });
      const started = await adminClient.post(`${path}/start`, { endsAt: futureIso(30) });
      expect(started.status, started.rawText).toBe(200);

      await loginAs(page, PERSONAS.admin.id);
      await page.goto(`${e2eEnv.baseUrl}/voting/${id}/manage`);
      await openMenu();
      await expect(page.getByRole('button', { name: 'Duplicate' })).toBeVisible();
      await expect(deleteItem).toHaveCount(0);

      await adminClient.post(`${path}/stop`);
      await page.reload();
      await openMenu();
      await deleteItem.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText('with all its votes and results')).toBeVisible();
      const confirm = dialog.getByRole('button', { name: 'Delete' });
      await expect(confirm).toBeDisabled();
      await assertWcagAA(page, 'Deleting a vote that was held');
      await dialog.getByRole('switch', { name: 'Delete the votes and results for good' }).click();
      await confirm.click();
      await expect(page).toHaveURL(/\/voting$/);
      expect((await adminClient.get(path)).status).toBe(404);
    } finally {
      await deleteVotingSession(adminClient, id);
    }
  });
});
