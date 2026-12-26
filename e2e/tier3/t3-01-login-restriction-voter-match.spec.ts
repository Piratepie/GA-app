import type { AuthUserDto, VotingSessionDto } from '../fixtures/index.js';
import {
  ApiClient,
  createVotingSession,
  deleteVotingSession,
  expect,
  futureIso,
  loginApiViaCas,
  PERSONAS,
  patchConfig,
  test,
  uniqueRunId,
  withConfigBackup,
} from '../fixtures/index.js';

test.describe
  .serial('Tier 3 — T3-01: Login Restriction × CAS Login × Voter Roll Email Auto-Match', () => {
    test('T3-01: Country/section allowlist blocks disallowed CAS user while matching allowed delegate email seat @m2 @cas @invariant', async ({
      adminClient,
    }) => {
      const runId = uniqueRunId('t301');
      await withConfigBackup(adminClient, async () => {
        expect(
          (
            await patchConfig(adminClient, {
              allowedCountries: ['Netherlands'],
              allowedSections: [],
            })
          ).status,
        ).toBe(200);

        const session = await createVotingSession(adminClient, {
          name: `T301 ${runId}`,
          type: 'FORM_SECRET',
          isWeighted: false,
          publishedSince: new Date().toISOString(),
        });

        try {
          await adminClient.put(`/api/v1/voting-sessions/${session.id}/ballots`, {
            ballots: [{ text: 'Approve?', majorityType: 'SIMPLE', options: ['Yes', 'No'] }],
          });
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/voters`, {
            voters: [
              {
                voterIdentifier: `NL-${runId}`,
                label: `ESN NL ${runId}`,
                weight: 1,
                holderUserId: null,
                holderEmail: PERSONAS.delegateNL.email,
              },
              {
                voterIdentifier: `IT-${runId}`,
                label: `ESN IT ${runId}`,
                weight: 1,
                holderUserId: null,
                holderEmail: PERSONAS.delegateIT.email,
              },
            ],
          });
          await adminClient.post(`/api/v1/voting-sessions/${session.id}/start`, {
            endsAt: futureIso(20),
            timezone: 'Europe/Brussels',
            sendOpenEmail: false,
          });

          // Disallowed country (Italy) rejected
          const itClient = await ApiClient.create();
          try {
            const itLogin = await loginApiViaCas(itClient, PERSONAS.delegateIT.id, {
              acceptJson: true,
            });
            expect(itLogin.status).toBe(403);
            expect((await itClient.get('/api/v1/auth/me')).status).toBe(401);
          } finally {
            await itClient.dispose();
          }

          // Allowed country (Netherlands) succeeds and auto-matches email seat
          const nlClient = await ApiClient.create();
          try {
            const nlLogin = await loginApiViaCas(nlClient, PERSONAS.delegateNL.id);
            expect(nlLogin.status).toBe(302);
            const me = await nlClient.get<AuthUserDto>('/api/v1/auth/me');
            expect(me.body.country).toBe('Netherlands');

            const d = await adminClient.get<VotingSessionDto>(
              `/api/v1/voting-sessions/${session.id}`,
            );
            const nlSeat = d.body.tickets?.find((t) => t.voterIdentifier === `NL-${runId}`);
            expect(nlSeat?.holderUserId).toBe(PERSONAS.delegateNL.id);

            const voteRes = await nlClient.post<{ recorded: boolean }>(
              `/api/v1/voting-sessions/${session.id}/vote`,
              {
                ticketId: nlSeat?.id,
                idempotencyKey: `t301-${runId}`,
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
            await nlClient.dispose();
          }
        } finally {
          await deleteVotingSession(adminClient, session.id);
        }
      });
    });
  });
