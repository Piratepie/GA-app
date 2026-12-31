import type {
  DecisionDto,
  DecisionImportResult,
  DecisionListDto,
  PermissionRoleDto,
  VotingSessionDto,
} from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildXlsx } from '../../src/core/spreadsheet.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { PAST_DECISION } from '../setup/decisions.js';
import { expectOk } from '../setup/expect-ok.js';
import { publishProposal, submitProposal } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { choicesFor, createVote, seatOf } from '../setup/voting.js';

const SEATS = [
  { voterIdentifier: 'NL', label: 'ESN Netherlands', weight: 3, holderUserId: 'delegate_nl' },
  { voterIdentifier: 'IT', label: 'ESN Italy', weight: 1, holderUserId: 'delegate_it' },
];

describe('Register of decisions (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let it_: ApiClient;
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
    [admin, nl, it_] = (await Promise.all(
      ['admin', 'delegate_nl', 'delegate_it'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient, ApiClient];
    eventId = (await createGaEventRow(pool, { name: 'GA Autumn 2026' })).id;
  });

  const list = (client: ApiClient, query = '') =>
    expectOk(client<DecisionListDto>('GET', `/decisions${query}`));
  const get = (client: ApiClient, id: string) =>
    expectOk(client<DecisionDto>('GET', `/decisions/${id}`));
  const titles = async (query: string) =>
    (await list(nl, query)).decisions.map((entry) => entry.title);
  const addPast = (extra: object = {}) =>
    expectOk(admin<DecisionDto>('POST', '/decisions', { ...PAST_DECISION, ...extra }));

  /** NL votes for the first option and IT for the second, and the vote ends. */
  async function holdVote(
    type: 'FORM_SECRET' | 'FORM_PUBLIC',
    isWeighted = true,
    eventId?: string,
    present = ['NL', 'IT'],
  ) {
    const session = await createVote(admin, {
      type,
      isWeighted,
      // The event already has its list
      ...(eventId ? { eventId } : { seats: SEATS }),
    });
    for (const [client, seat, option] of [
      [nl, 'NL', 0],
      [it_, 'IT', 1],
    ] as const) {
      if (!present.includes(seat)) continue;
      await expectOk(
        client('POST', `/voting-sessions/${session.id}/vote`, {
          ticketId: seatOf(session, seat),
          choices: choicesFor(session, option),
          idempotencyKey: `register-${session.id}-${seat}`,
        }),
      );
    }
    await admin('POST', `/voting-sessions/${session.id}/stop`);
    return session;
  }
  const publishResults = (session: VotingSessionDto) =>
    expectOk(admin('POST', `/voting-sessions/${session.id}/publish-results`));

  it('has a vote only after its results are published, also when it is archived', async () => {
    const session = await holdVote('FORM_SECRET');
    expect((await list(admin)).total).toBe(0);
    await publishResults(session);
    await expectOk(admin('POST', `/voting-sessions/${session.id}/archive`));

    const { decisions } = await list(nl);
    expect(decisions).toMatchObject([
      {
        source: 'VOTE',
        title: 'Approve the budget?',
        result: null,
        outcome: 'ADOPTED',
        kind: 'OTHER',
      },
    ]);
    const detail = await get(nl, decisions[0]?.id ?? '');
    expect(detail.ballot).toMatchObject({
      validWeight: 4,
      absentWeight: 0,
      majority: { id: 'SIMPLE' },
    });
    expect(detail.ballot?.options.map((option) => option.weight)).toEqual([3, 1]);
  });

  it.each(['FORM_SECRET', 'FORM_PUBLIC'] as const)(
    'never says who voted what (%s)',
    async (type) => {
      await publishResults(await holdVote(type));
      const id = (await list(admin)).decisions[0]?.id ?? '';
      const text = JSON.stringify([await get(admin, id), await list(admin)]);
      expect(text).not.toMatch(/ESN Netherlands|ESN Italy|delegate_|voters/i);
    },
  );

  it('counts a show of hands that was written down per seat', async () => {
    const vote = await createVote(admin, {
      type: 'IMMEDIATE',
      seats: SEATS,
      isWeighted: true,
    });
    const [ballot] = vote.ballots;
    const [approve, reject] = ballot?.options ?? [];
    await expectOk(
      admin('POST', `/voting-sessions/${vote.id}/immediate-results`, {
        publish: true,
        ballotCounts: [
          {
            ballotId: ballot?.id,
            seatChoices: { [seatOf(vote, 'NL')]: reject?.id, [seatOf(vote, 'IT')]: approve?.id },
          },
        ],
      }),
    );
    const detail = await get(nl, `vote-${ballot?.id}`);
    expect(detail).toMatchObject({ result: null, outcome: 'REJECTED' });
    expect(detail.ballot?.options.map((option) => option.weight)).toEqual([1, 3]);
    expect(JSON.stringify(detail)).not.toContain('ESN Italy');
  });

  it('shows a proposal and its vote as one decision', async () => {
    const proposal = await publishProposal(admin, await submitProposal(admin, { eventId }));
    const amendment = await publishProposal(
      admin,
      await submitProposal(admin, {
        eventId,
        parentId: proposal.id,
        title: 'Not 40 but 45',
        proposedText: 'Documents are sent 45 days before.',
      }),
    );
    expect((await list(admin)).total).toBe(0);

    const session = await holdVote('FORM_PUBLIC');
    const decide = (id: string, input: object) =>
      expectOk(admin('PUT', `/proposals/${id}/decision`, input));
    await decide(amendment.id, { outcome: 'ADOPTED' });
    await decide(proposal.id, { outcome: 'ADOPTED', votingSessionId: session.id });
    // Decided, but the results of the vote are not public yet.
    expect(await get(nl, `proposal-${proposal.id}`)).toMatchObject({
      outcome: 'ADOPTED',
      ballot: null,
      votingSession: null,
    });

    await publishResults(session);
    const { decisions } = await list(nl);
    expect(decisions.map((entry) => entry.reference).sort()).toEqual(['P1', 'P1-A1']);
    expect(await get(nl, `proposal-${proposal.id}`)).toMatchObject({
      assembly: 'GA Autumn 2026',
      text: 'Documents are sent 40 days before.',
      previousText: 'Documents are sent 30 days before.',
      ballot: { validWeight: 4 },
      amendments: [{ title: 'P1-A1: Not 40 but 45', outcome: 'ADOPTED' }],
    });
  });

  it('says that a vote adopted a proposal before anybody records it', async () => {
    const proposal = await publishProposal(admin, await submitProposal(admin, { eventId }));
    const session = await holdVote('FORM_PUBLIC');
    await expectOk(
      admin('PUT', `/proposals/${proposal.id}/decision`, { votingSessionId: session.id }),
    );
    await publishResults(session);
    expect(await get(nl, `proposal-${proposal.id}`)).toMatchObject({ outcome: 'ADOPTED' });
  });

  it('lists an amendment that a vote adopted before anybody records it', async () => {
    const proposal = await publishProposal(admin, await submitProposal(admin, { eventId }));
    const amendment = await publishProposal(
      admin,
      await submitProposal(admin, {
        eventId,
        parentId: proposal.id,
        title: 'Not 40 but 45',
        proposedText: 'Documents are sent 45 days before.',
      }),
    );
    const session = await holdVote('FORM_PUBLIC');
    await expectOk(admin('PUT', `/proposals/${proposal.id}/decision`, { outcome: 'ADOPTED' }));
    await expectOk(
      admin('PUT', `/proposals/${amendment.id}/decision`, { votingSessionId: session.id }),
    );
    await publishResults(session);
    expect((await get(nl, `proposal-${proposal.id}`)).amendments).toMatchObject([
      { title: 'P1-A1: Not 40 but 45', outcome: 'ADOPTED' },
    ]);
  });

  it('gives a choice between candidates a winner and no outcome', async () => {
    const vote = await createVote(admin, { type: 'IMMEDIATE', seats: SEATS, start: false });
    const { ballots } = await expectOk(
      admin<VotingSessionDto>('PUT', `/voting-sessions/${vote.id}/ballots`, {
        ballots: [{ text: 'President', majorityType: 'SIMPLE', options: ['Anna', 'Boris'] }],
      }),
    );
    const [ballot] = ballots;
    await expectOk(admin('POST', `/voting-sessions/${vote.id}/start`, {}));
    await expectOk(
      admin('POST', `/voting-sessions/${vote.id}/immediate-results`, {
        publish: true,
        ballotCounts: [
          { ballotId: ballot?.id, optionWeights: { [ballot?.options[0]?.id ?? '']: 2 } },
        ],
      }),
    );
    expect((await list(nl)).decisions).toMatchObject([{ result: 'Anna', outcome: null }]);

    // A recorded outcome does not say which option won
    const proposal = await publishProposal(admin, await submitProposal(admin, { eventId }));
    await expectOk(
      admin('PUT', `/proposals/${proposal.id}/decision`, {
        outcome: 'ADOPTED',
        votingSessionId: vote.id,
      }),
    );
    expect((await list(nl)).decisions).toMatchObject([{ result: 'Anna', outcome: 'ADOPTED' }]);
  });

  it('refuses a yes or no question with three options', async () => {
    const vote = await createVote(admin, { type: 'IMMEDIATE', start: false });
    const { status } = await admin('PUT', `/voting-sessions/${vote.id}/ballots`, {
      ballots: [
        { text: 'Host', majorityType: 'SIMPLE', isApproval: true, options: ['A', 'B', 'C'] },
      ],
    });
    expect(status).toBe(400);
  });

  it('does not guess which ballot belongs to which proposal', async () => {
    const first = await publishProposal(admin, await submitProposal(admin, { eventId }));
    const second = await publishProposal(
      admin,
      await submitProposal(admin, { eventId, title: 'Second' }),
    );
    const session = await createVote(admin, { type: 'IMMEDIATE', seats: SEATS, start: false });
    await expectOk(
      admin('PUT', `/voting-sessions/${session.id}/ballots`, {
        ballots: ['P2: Second', 'Something else'].map((text) => ({
          text,
          majorityType: 'SIMPLE',
          options: ['For', 'Against'],
        })),
      }),
    );
    for (const { id } of [first, second]) {
      await expectOk(
        admin('PUT', `/proposals/${id}/decision`, {
          outcome: 'REJECTED',
          votingSessionId: session.id,
        }),
      );
    }
    await expectOk(admin('POST', `/voting-sessions/${session.id}/start`, {}));
    await expectOk(
      admin('POST', `/voting-sessions/${session.id}/immediate-results`, {
        publish: true,
        ballotCounts: [],
      }),
    );
    const found = await list(nl);
    expect(found.decisions.map((entry) => entry.title).sort()).toEqual([
      'More days for documents',
      'Second',
      'Something else',
    ]);
    expect((await get(nl, `proposal-${second.id}`)).ballot?.text).toBe('P2: Second');
    const unclear = await get(nl, `proposal-${first.id}`);
    expect(unclear.ballot).toBeNull();
    expect(unclear.votingSession?.id).toBe(session.id);
  });

  it('lets the team leave out a test vote, and bring it back', async () => {
    await publishResults(await holdVote('FORM_SECRET'));
    const id = (await list(admin)).decisions[0]?.id ?? '';
    const set = (isIncluded: boolean) =>
      expectOk(admin('PUT', `/decisions/${id}/register`, { kind: 'ELECTION', isIncluded }));
    await set(false);
    expect((await list(nl)).total).toBe(0);
    expect((await nl('GET', `/decisions/${id}`)).status).toBe(404);
    expect((await list(admin)).decisions).toMatchObject([{ isIncluded: false, kind: 'ELECTION' }]);
    await set(true);
    expect((await list(nl)).total).toBe(1);
  });

  it('searches and filters, the newest first', async () => {
    await addPast();
    await addPast({
      decidedOn: '2023-05-06',
      assembly: 'AGM Porto 2023',
      title: 'President',
      kind: 'ELECTION',
      outcome: null,
      result: 'Elected: Ana Example',
      text: '',
    });
    expect(await titles('')).toEqual(['President', 'A new membership fee']);
    // Accents, capitals and the order of words do not matter.
    expect(await titles('?search=MALAGA%20fee')).toEqual(['A new membership fee']);
    expect(await titles('?search=budget%20ana')).toEqual([]);
    expect(await titles('?year=2023')).toEqual(['President']);
    expect(await titles('?kind=INTERNAL_RULES&outcome=ADOPTED')).toEqual(['A new membership fee']);
    expect(await titles('?pageSize=1&page=2')).toEqual(['A new membership fee']);
    expect(await list(nl, '?year=2023')).toMatchObject({
      assemblies: ['AGM Porto 2023', 'AGM Málaga 2019'],
      years: ['2023', '2019'],
      canManage: false,
    });
  });

  it('keeps a past decision once, and changes only those', async () => {
    const { id } = await addPast();
    expect((await admin('POST', '/decisions', PAST_DECISION)).status).toBe(409);
    const changed = await expectOk(
      admin<DecisionDto>('PUT', `/decisions/${id}`, { ...PAST_DECISION, against: null }),
    );
    expect(changed.pastVotes).toEqual({ inFavour: 210, against: null, abstentions: null });
    expect(
      (await admin('POST', '/decisions', { ...PAST_DECISION, sourceUrl: 'javascript:alert(1)' }))
        .status,
    ).toBe(400);

    await publishResults(await holdVote('FORM_SECRET'));
    const vote = (await list(admin)).decisions.find((entry) => entry.source === 'VOTE');
    expect((await admin('DELETE', `/decisions/${vote?.id}`)).status).toBe(409);
    expect((await admin('DELETE', `/decisions/${id}`)).status).toBe(204);
    expect((await list(nl)).total).toBe(1);

    const log = await bundle.prismaHandle.prisma.activityLogEntry.findMany({
      where: { targetId: id },
      orderBy: { seq: 'asc' },
    });
    expect(log.map((entry) => entry.action)).toEqual([
      'decisions.added',
      'decisions.changed',
      'decisions.deleted',
    ]);
    expect(log[1]?.details).toContain('against');
  });

  it('imports a whole file or nothing, and skips what is there already', async () => {
    const upload = (content: string | Buffer, name: string) => {
      const form = new FormData();
      form.append(
        'file',
        new File([typeof content === 'string' ? content : new Uint8Array(content)], name),
      );
      return admin<DecisionImportResult & { error?: { message: string } }>(
        'POST',
        '/decisions/import',
        form,
      );
    };
    const wrong = await upload(
      'date,assembly,title,outcome\n2020-05-01,AGM,Fee,Adopted\n31/02/2020,AGM,Name,Adopted\n',
      'old.csv',
    );
    expect(wrong.status).toBe(400);
    expect(wrong.body.error?.message).toContain('Row 3: date');
    expect((await list(admin)).total).toBe(0);

    const file = await buildXlsx([
      {
        name: 'Decisions',
        header: ['Date', 'Assembly', 'Title', 'Kind', 'Outcome', 'inFavour'],
        rows: [
          [new Date('2018-04-21T00:00:00Z'), 'AGM 2018', 'Fee', 'Internal Rules', 'adopted', 12],
          ['21/4/2018', 'AGM 2018', 'Name', 'statutes', 'Rejected', null],
        ],
      },
    ]);
    expect((await upload(file, 'old.xlsx')).body).toEqual({ imported: 2, skipped: 0 });
    expect((await upload(file, 'old.xlsx')).body).toEqual({ imported: 0, skipped: 2 });
    const { decisions } = await list(nl);
    expect(decisions).toMatchObject([
      { title: 'Fee', decidedOn: '2018-04-21', kind: 'INTERNAL_RULES', outcome: 'ADOPTED' },
      { title: 'Name', decidedOn: '2018-04-21', kind: 'STATUTES', outcome: 'REJECTED' },
    ]);
  });

  it('gives the chairing team the permission', async () => {
    const { roles } = await expectOk(
      admin<{ roles: PermissionRoleDto[] }>('GET', '/permission-roles'),
    );
    const role = roles.find((entry) => entry.id === 'role-chairing-team');
    expect(role?.permissions).toContain('decisions.manage');
  });

  it('keeps a vote without a quorum, and says that it decided nothing', async () => {
    const event = await expectOk(admin<{ id: string }>('POST', '/events', { name: 'GA' }));
    const rollCall = await createVote(admin, {
      eventId: event.id,
      type: 'ROLL_CALL',
      seats: SEATS,
      isWeighted: true,
    });
    // Only IT (weight 1 of 4) is present -> HALF_OF_VOTES quorum is not met.
    await expectOk(
      admin('PUT', `/voting-sessions/${rollCall.id}/tickets/${seatOf(rollCall, 'IT')}/presence`, {
        present: true,
      }),
    );
    const session = await holdVote('FORM_SECRET', true, event.id, ['IT']);
    await publishResults(session);

    const { decisions } = await list(nl);
    expect(decisions.length).toBeGreaterThan(0);
    for (const decision of decisions) {
      expect(decision).toMatchObject({ isWithoutQuorum: true, result: null });
    }
  });
});
