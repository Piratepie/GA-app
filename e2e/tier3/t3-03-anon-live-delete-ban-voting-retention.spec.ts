import type { AuthUserDto, VotingSessionDto } from '../fixtures/index.js';
import {
  createCategory,
  createEvent,
  createTopic,
  createVotingSession,
  deleteVotingSession,
  expect,
  futureIso,
  PERSONAS,
  SseClient,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 3 — T3-03: Anon Live Delete-and-Ban × Q&A Ban × Statutory Vote Retention', () => {
    test('T3-03: Atomic delete-and-ban strips anon identity, blocks Q&A/live, preserves statutory vote @m4 @sse @invariant', async ({
      adminClient,
      clientAs,
    }) => {
      const runId = uniqueRunId('t303');
      await withConfigBackup(adminClient, async () => {
        const cat = await createCategory(adminClient);
        const evt = await createEvent(adminClient);
        const targetClient = await clientAs('delegateIT');
        const nlClient = await clientAs('delegateNL');

        const live = await createTopic(adminClient, {
          type: 'LIVE',
          name: `T303Live ${runId}`,
          content: '<p>Live</p>',
          categoryId: cat.id,
          eventId: evt.id,
          publishedSince: new Date().toISOString(),
          mustBeSigned: false,
          appreciations: true,
        });
        await adminClient.post(`/api/v1/topics/${live.id}/open`);

        const std = await createTopic(adminClient, {
          type: 'STANDARD',
          name: `T303Std ${runId}`,
          content: '<p>Std</p>',
          categoryId: cat.id,
          eventId: evt.id,
          publishedSince: new Date().toISOString(),
          subjects: [{ type: 'USER', userId: PERSONAS.delegateNL.id }],
        });

        const vote = await createVotingSession(adminClient, {
          name: `T303Vote ${runId}`,
          type: 'FORM_SECRET',
          isWeighted: false,
          publishedSince: new Date().toISOString(),
        });
        await adminClient.put(`/api/v1/voting-sessions/${vote.id}/ballots`, {
          ballots: [{ text: 'Statutory', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
        });
        await adminClient.post(`/api/v1/voting-sessions/${vote.id}/voters`, {
          voters: [
            {
              voterIdentifier: `IT-${runId}`,
              label: `IT ${runId}`,
              weight: 1,
              holderUserId: PERSONAS.delegateIT.id,
            },
          ],
        });
        await adminClient.post(`/api/v1/voting-sessions/${vote.id}/start`, {
          endsAt: futureIso(20),
          timezone: 'Europe/Brussels',
          sendOpenEmail: false,
        });

        const sse = await SseClient.open(
          `/api/v1/sse/topics/${live.id}`,
          await nlClient.extractCookieHeader(),
        );
        try {
          await sse.waitForEvent((f) => f.event === 'connected', 5_000);

          const anonMsg = await targetClient.post<{ id: string }>(
            `/api/v1/topics/${live.id}/messages`,
            { type: 'QUESTION', summary: `Anon ${runId}`, text: 'Body', anonymous: true },
          );
          expect(anonMsg.status).toBe(201);

          const msgs = await nlClient.get(`/api/v1/topics/${live.id}/messages`);
          expect(msgs.rawText).not.toContain('authorUserId');
          expect(msgs.rawText).not.toContain(PERSONAS.delegateIT.id);

          const delBan = await adminClient.post(
            `/api/v1/topics/${live.id}/messages/${anonMsg.body.id}/delete-and-ban`,
          );
          expect([200, 204]).toContain(delBan.status);

          expect((await targetClient.get<AuthUserDto>('/api/v1/auth/me')).body.isBanned).toBe(true);
          expect(
            (
              await targetClient.post(`/api/v1/topics/${std.id}/questions`, {
                summary: 'Blocked',
                text: 'Blocked',
              })
            ).status,
          ).toBe(403);
          expect(
            (
              await targetClient.post(`/api/v1/topics/${live.id}/messages`, {
                type: 'QUESTION',
                summary: 'Blocked',
                text: 'Blocked',
                anonymous: true,
              })
            ).status,
          ).toBe(403);

          // Read access and statutory voting seat remain intact!
          expect((await targetClient.get(`/api/v1/topics/${std.id}`)).status).toBe(200);
          const d = await adminClient.get<VotingSessionDto>(`/api/v1/voting-sessions/${vote.id}`);
          const voteRes = await targetClient.post<{ recorded: boolean }>(
            `/api/v1/voting-sessions/${vote.id}/vote`,
            {
              ticketId: d.body.tickets?.[0]?.id,
              idempotencyKey: `stat-${runId}`,
              choices: [
                {
                  ballotId: d.body.ballots?.[0]?.id,
                  optionId: d.body.ballots?.[0]?.options[0]?.id,
                },
              ],
            },
          );
          expect(voteRes.status).toBe(200);
          expect(voteRes.body.recorded).toBe(true);
        } finally {
          sse.close();
          await deleteVotingSession(adminClient, vote.id);
          await adminClient.delete(`/api/v1/topics/${live.id}`);
          await adminClient.delete(`/api/v1/topics/${std.id}`);
          await adminClient.delete(`/api/v1/categories/${cat.id}`);
          await adminClient.delete(`/api/v1/events/${evt.id}`);
        }
      });
    });
  });
