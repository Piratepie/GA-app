import type { AgendaDto, SaveAgendaItemInput, VotingSessionDto } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { publishProposal, submitProposal } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { choicesFor, createVote, seatOf } from '../setup/voting.js';
import { docxText } from '../setup/word.js';

const SEATS = [
  { voterIdentifier: 'NL', label: 'ESN Netherlands', weight: 7, holderUserId: 'delegate_nl' },
  { voterIdentifier: 'IT', label: 'ESN Italy', weight: 2, holderUserId: 'delegate_it' },
  { voterIdentifier: 'XX', label: 'ESN Absent', weight: 1 },
];

describe('Draft minutes (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let italy: ApiClient;
  let eventId: string;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
  });

  afterAll(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await bundle.cleanup();
  });

  beforeEach(async () => {
    const { pool } = bundle.prismaHandle;
    await resetDatabase(pool);
    await seedBaseFixtures(pool);
    [admin, nl, italy] = (await Promise.all(
      ['admin', 'delegate_nl', 'delegate_it'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient, ApiClient];
    eventId = (await createGaEventRow(pool, { name: 'GA Spring' })).id;
    await expectOk(
      admin('PUT', `/events/${eventId}`, { name: 'GA Spring', startsOn: '2027-05-13' }),
    );
  });

  const minutes = async () => {
    const response = await bundle.app.request(`/api/v1/minutes/${eventId}?format=docx`, {
      headers: { cookie: admin.cookie ?? '' },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain('GA Spring - draft minutes.docx');
    return docxText(await response.arrayBuffer());
  };
  const addItem = async (input: Partial<SaveAgendaItemInput> & { title: string }) => {
    const agenda = await expectOk(admin<AgendaDto>('POST', `/agenda/${eventId}/items`, input));
    return agenda.items.at(-1)?.id ?? '';
  };
  const inEvent = (session: VotingSessionDto) =>
    expectOk(admin('PUT', `/voting-sessions/${session.id}`, { eventId }));
  /** Everybody who is there votes: 7 for, 2 against. */
  const hold = async (type: 'FORM_SECRET' | 'FORM_PUBLIC', publish = true) => {
    const session = await createVote(admin, { type, seats: SEATS, isWeighted: true, start: false });
    await inEvent(session);
    await expectOk(
      admin('POST', `/voting-sessions/${session.id}/start`, {
        endsAt: new Date(Date.now() + 600_000).toISOString(),
      }),
    );
    for (const [client, seat, choice] of [
      [nl, 'NL', 0],
      [italy, 'IT', 1],
    ] as const) {
      await expectOk(
        client('POST', `/voting-sessions/${session.id}/vote`, {
          ticketId: seatOf(session, seat),
          choices: choicesFor(session, choice),
          idempotencyKey: `${session.id}-${seat}-key`,
        }),
      );
    }
    await expectOk(admin('POST', `/voting-sessions/${session.id}/stop`));
    if (publish) await expectOk(admin('POST', `/voting-sessions/${session.id}/publish-results`));
    return session.id;
  };
  const rollCall = async () => {
    const session = await createVote(admin, {
      type: 'ROLL_CALL',
      seats: SEATS,
      isWeighted: true,
      start: false,
    });
    await inEvent(session);
    await expectOk(
      admin('POST', `/voting-sessions/${session.id}/roll-call/results`, {
        presentSeatIds: [seatOf(session, 'NL'), seatOf(session, 'IT')],
        publish: true,
      }),
    );
    return session.id;
  };

  it('has the attendance, the speakers and what was decided', async () => {
    const rollCallId = await rollCall();
    const voteId = await hold('FORM_SECRET');
    const proposal = await publishProposal(
      admin,
      await submitProposal(admin, { eventId, kind: 'OTHER' }),
    );
    await expectOk(
      admin('PUT', `/proposals/${proposal.id}/decision`, {
        outcome: 'ADOPTED',
        votingSessionId: voteId,
      }),
    );
    await addItem({
      title: 'Roll call',
      startsAt: '2027-05-13T07:00:00.000Z',
      votingSessionId: rollCallId,
    });
    const itemId = await addItem({
      title: 'Budget',
      description: 'The plans for <2028> & later',
      // Already the next day in Brussels.
      startsAt: '2027-05-15T22:30:00.000Z',
      proposalId: proposal.id,
    });
    await expectOk(admin('PUT', `/agenda/${eventId}`, { isPublished: true }));
    await expectOk(admin('PUT', `/agenda/${eventId}/current`, { itemId }));
    const subject = { kind: 'QUESTION', title: 'Travel costs', context: 'Is it still enough?' };
    for (const name of ['First speaker', 'Covered speaker', 'Rejected speaker', 'Never called']) {
      await expectOk(admin('POST', `/agenda/${eventId}/speakers`, { name, ...subject }));
    }
    const { waiting } = await expectOk(admin<AgendaDto>('GET', `/agenda?eventId=${eventId}`));
    await expectOk(admin('POST', `/agenda/${eventId}/speakers/${waiting[0]?.id}/call`));

    await expectOk(
      admin('POST', `/agenda/${eventId}/speakers/${waiting[1]?.id}/covered`, {
        coveredBy: 'First speaker',
      }),
    );

    await expectOk(
      admin('POST', `/agenda/${eventId}/speakers/${waiting[2]?.id}/reject`, {
        reason: 'In bad faith',
      }),
    );

    const text = await minutes();
    expect(text).toMatch(/ESN Netherlands\n.+\nYes\n7\n/);
    expect(text).toMatch(/ESN Absent\n\nNo\n1\n/);
    expect(text).toContain('Quorum: reached. 2 of 3 seats were present, with 9 of 10 votes');
    expect(text).toContain('Sunday, 16 May 2027');
    expect(text).toContain('The plans for <2028> & later');
    expect(text).toContain('P1: More days for documents, proposed by');
    expect(text).toContain('First speaker (question): Travel costs. [Summary]');
    expect(text).toContain(
      'Covered speaker (question): Travel costs. Already covered by First speaker.',
    );
    expect(text).toContain('[Written beforehand] Is it still enough?');
    expect(text).not.toContain('Never called');
    expect(text).not.toContain('Rejected speaker');
    // Of 10 votes 7 were for and 2 against; the absent one does not count for the majority.
    expect(text).toContain('Approve\n7\n70.00%\n77.78%\n');
    expect(text).toContain('Absent\n1\n10.00%\n');
    expect(text).toContain('Adopted: “Approve” had 77.78%.');
    // 30 days after the last day on the agenda.
    expect(text).toContain('by Tuesday, 15 June 2027');
  });

  it('names voters for a public vote only', async () => {
    await hold('FORM_SECRET');
    expect(await minutes()).not.toMatch(/ESN (Netherlands|Italy)/);
    await hold('FORM_PUBLIC');
    expect(await minutes()).toMatch(/Approve: ESN Netherlands\nReject: ESN Italy/);
  });

  it('prints a vote on several items once, and leaves out results that are not published', async () => {
    const votingSessionId = await hold('FORM_SECRET');
    await addItem({ title: 'First amendment', votingSessionId });
    await addItem({ title: 'Second amendment', votingSessionId });
    const text = await minutes();
    expect(text.match(/Voting: Budget 2027/g)).toHaveLength(1);
    expect(text).toContain('The results of “Budget 2027” are under “First amendment”.');

    await bundle.prismaHandle.prisma.votingSession.deleteMany({});
    await hold('FORM_SECRET', false);
    const draft = await minutes();
    expect(draft).toContain('their results are not published: “Budget 2027”');
    expect(draft).not.toContain('77.78%');
  });

  it('is Markdown unless Word is asked for', async () => {
    await hold('FORM_SECRET');
    await addItem({ title: '1. Budget | *2028*', description: '# not a heading\n- not a list' });
    await expectOk(admin('PUT', `/agenda/${eventId}`, { isPublished: true }));
    const { items } = await expectOk(admin<AgendaDto>('GET', `/agenda?eventId=${eventId}`));
    await expectOk(admin('PUT', `/agenda/${eventId}/current`, { itemId: items[0]?.id }));
    const { waiting } = await expectOk(
      admin<AgendaDto>('POST', `/agenda/${eventId}/speakers`, {
        name: 'Guest',
        title: '[Click](https://example.org)',
        context: '<img src="https://example.org">',
      }),
    );
    await expectOk(admin('POST', `/agenda/${eventId}/speakers/${waiting[0]?.id}/call`));
    const response = await bundle.app.request(`/api/v1/minutes/${eventId}`, {
      headers: { cookie: admin.cookie ?? '' },
    });
    expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(response.headers.get('content-disposition')).toContain('GA Spring - draft minutes.md');
    const text = await response.text();
    expect(text).toMatch(/^# GA Spring\n\nMinutes\n/);
    expect(text).toContain('### 1\\. Budget \\| \\*2028\\*\n');
    expect(text).toContain('\\# not a heading  \n\\- not a list');
    expect(text).toContain('| **Approve** | **7** | **70.00%** | **77.78%** |');
    // What members write cannot become a link or a picture.
    expect(text).not.toMatch(/(?<!\\)\[Click|(?<!\\)<img/);
    expect(text).toContain('**[Written beforehand]** ');
    expect(text).toContain('**Outcome:** Adopted: “Approve” had 77.78%.');
  });

  it('uses the number of days from the settings', async () => {
    await bundle.prismaHandle.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { gaRules: { minutesDays: 14 } },
    });
    expect(await minutes()).toContain('by Thursday, 27 May 2027');
  });

  it('reports no valid decision when quorum was not reached', async () => {
    const rc = await createVote(admin, {
      type: 'ROLL_CALL',
      seats: SEATS,
      isWeighted: true,
      start: false,
    });
    await inEvent(rc);
    // Only IT (weight 2 of 10) is present -> HALF_OF_VOTES quorum is not reached.
    await expectOk(
      admin('POST', `/voting-sessions/${rc.id}/roll-call/results`, {
        presentSeatIds: [seatOf(rc, 'IT')],
        publish: true,
      }),
    );
    await hold('FORM_SECRET');

    const response = await bundle.app.request(`/api/v1/minutes/${eventId}`, {
      headers: { cookie: admin.cookie ?? '' },
    });
    expect(response.status).toBe(200);
    const md = await response.text();
    expect(md).toContain('Quorum: not reached.');
    expect(md).toContain('Quorum not reached — no valid decision.');
    expect(md).not.toContain('“Approve” won');
    expect(md).not.toContain('| **Approve** |');
  });
});
