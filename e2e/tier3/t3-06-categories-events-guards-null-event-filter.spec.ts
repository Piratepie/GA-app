import type { VotingSessionDto } from '../fixtures/index.js';
import {
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  expect,
  PERSONAS,
  test,
  uniqueRunId,
} from '../fixtures/index.js';

test.describe('Tier 3 — T3-06: Categories & Events 409 Guards × Null-Event Voting Filter (Bug #20)', () => {
  test('T3-06: 409 guards hold while referenced by Topics/Sessions, ?eventId= handles null-event sessions, delete succeeds once unreferenced @m4 @bug-fix', async ({
    adminClient,
    clientAs,
  }) => {
    const runId = uniqueRunId('t306');
    const delClient = await clientAs('delegateNL');

    const cat = await createCategory(adminClient, `Cat306 ${runId}`, 'ESNcyan');
    const evt = await createEvent(adminClient, `Evt306 ${runId}`);

    const t1 = await createTopic(adminClient, {
      type: 'STANDARD',
      name: `T1 ${runId}`,
      content: '<p>Std</p>',
      categoryId: cat.id,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
      subjects: [{ type: 'USER', userId: PERSONAS.delegateIT.id }],
    });
    const v1 = await createVotingSession(adminClient, {
      name: `V1 ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      eventId: evt.id,
      publishedSince: new Date().toISOString(),
    });
    const v2 = await createVotingSession(adminClient, {
      name: `V2Null ${runId}`,
      type: 'FORM_SECRET',
      isWeighted: false,
      eventId: null,
      publishedSince: new Date().toISOString(),
    });

    try {
      expect((await adminClient.delete(`/api/v1/categories/${cat.id}`)).status).toBe(409);
      expect((await adminClient.delete(`/api/v1/events/${evt.id}`)).status).toBe(409);

      const filtered = await delClient.get<{ sessions: VotingSessionDto[] }>(
        `/api/v1/voting-sessions?eventId=${encodeURIComponent(evt.id)}`,
      );
      expect(filtered.status).toBe(200);
      expect(filtered.body.sessions.some((s) => s.id === v1.id)).toBe(true);
      expect(filtered.body.sessions.some((s) => s.id === v2.id)).toBe(false);

      await adminClient.delete(`/api/v1/topics/${t1.id}`);
      await adminClient.delete(`/api/v1/voting-sessions/${v1.id}`);

      expect((await adminClient.delete(`/api/v1/categories/${cat.id}`)).status).toBe(204);
      expect((await adminClient.delete(`/api/v1/events/${evt.id}`)).status).toBe(204);
    } finally {
      await adminClient.delete(`/api/v1/voting-sessions/${v2.id}`);
    }
  });
});
