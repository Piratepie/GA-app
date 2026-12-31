import type {
  DelegationDto,
  DelegationListDto,
  RegisteredVotersDto,
  SaveDelegationPayload,
  SeatListDto,
  UserSummaryDto,
  VotingResultsDto,
  VotingSessionDto,
} from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import * as asn1js from 'asn1js';
import { ContentInfo, SignedData } from 'pkijs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { confirmedVoters } from '../../src/core/delegations.js';
import { loadSeal } from '../../src/features/delegations/seal.js';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import {
  acceptProxy,
  confirm,
  createOrganisations,
  uploadLetter,
  votingDelegate,
} from '../setup/delegations.js';
import { expectOk } from '../setup/expect-ok.js';
import { dayFromNow } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';
import { choicesFor, createVote, inMinutes, seatOf } from '../setup/voting.js';
import { docxText } from '../setup/word.js';

interface ErrorBody {
  error?: { code: string };
}

/** Checks the seal the way a PDF reader does, over all bytes outside the seal itself. */
async function isSealIntact(pdf: Buffer): Promise<boolean> {
  const range = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/.exec(pdf.toString('latin1'));
  const [start = 0, length = 0, next = 0, rest = 0] = (range ?? []).slice(1).map(Number);
  expect(next + rest).toBe(pdf.length);
  const hex = pdf.subarray(start + length + 1, next - 1).toString('latin1');
  const { result } = asn1js.fromBER(new Uint8Array(Buffer.from(hex, 'hex')).buffer);
  const seal = new SignedData({ schema: new ContentInfo({ schema: result }).content });
  const data = Buffer.concat([pdf.subarray(start, start + length), pdf.subarray(next)]);
  return seal.verify({ signer: 0, data: new Uint8Array(data).buffer }).catch(() => false);
}

describe('Registration of delegates and proxies (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let it_: ApiClient;
  let eventId: string;
  let no: Record<string, string>;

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
    eventId = (await createGaEventRow(pool, { name: 'GA' })).id;
    no = await createOrganisations(bundle, {
      NL: 'Netherlands',
      IT: 'Italy',
      ES: 'Spain',
      DE: 'Germany',
    });
    await bundle.deps.prisma.permissionRole.create({
      data: {
        name: 'Boards under test',
        permissions: ['delegations.submit'],
        members: { create: ['delegate_nl', 'delegate_it'].map((userId) => ({ userId })) },
      },
    });
    await startIn(30);
  });

  const startIn = (days: number) =>
    expectOk(admin('PUT', `/events/${eventId}`, { name: 'GA', startsOn: dayFromNow(days) }));
  const list = (client: ApiClient) =>
    expectOk(client<DelegationListDto>('GET', `/delegations?eventId=${eventId}`));
  const trySave = (client: ApiClient, code: string, input: SaveDelegationPayload) =>
    client<DelegationDto & ErrorBody>('PUT', `/delegations/${eventId}/${no[code]}`, input);
  const save = (client: ApiClient, code: string, input: SaveDelegationPayload) =>
    expectOk(trySave(client, code, input));
  const codeOf = async (result: Promise<{ body: ErrorBody }>) => (await result).body.error?.code;
  const proxyTo = (code: string): SaveDelegationPayload => ({
    delegateIds: [],
    proxyOrganisationId: no[code] ?? '',
  });

  it('is sent in with a signed letter, sent back, changed and confirmed', async () => {
    const documentId = await uploadLetter(nl);
    // The private file of somebody else cannot be linked, and so not be read.
    expect(await codeOf(trySave(it_, 'IT', { ...votingDelegate('delegate_it'), documentId }))).toBe(
      'INVALID_ATTACHMENT',
    );

    const sent = await save(nl, 'NL', { ...votingDelegate('delegate_nl'), documentId });
    expect(sent).toMatchObject({ status: 'SUBMITTED', canEdit: true, problem: null });
    expect(sent.voter?.id).toBe('delegate_nl');
    expect((await list(it_)).delegations).toEqual([]);
    expect((await list(admin)).delegations).toHaveLength(1);
    expect((await admin('GET', `/media/attachments/${documentId}`)).status).toBe(200);
    expect((await it_('GET', `/media/attachments/${documentId}`)).status).toBe(403);

    const review = { updatedAt: sent.updatedAt };
    const path = `/delegations/${sent.id}/review`;
    expect((await admin('POST', path, { ...review, decision: 'RETURN' })).status).toBe(400);
    await expectOk(admin('POST', path, { ...review, decision: 'RETURN', note: 'Not signed' }));
    expect(bundle.jobQueue.emailJobs.at(-1)).toMatchObject({
      templateKey: 'notify-delegation-reviewed',
    });
    const [returned] = (await list(nl)).delegations;
    expect(returned).toMatchObject({ status: 'RETURNED', reviewNote: 'Not signed' });

    const input = { ...votingDelegate('delegate_nl'), documentId };
    expect(await codeOf(trySave(nl, 'NL', input))).toBe('DELEGATION_CHANGED');
    const again = await save(nl, 'NL', { ...input, updatedAt: returned?.updatedAt ?? '' });
    expect(await confirm(admin, again)).toMatchObject({ status: 'CONFIRMED', reviewNote: null });

    // The letter names who votes, so it does not count for somebody else.
    const { updatedAt } = (await list(nl)).delegations[0] as DelegationDto;
    const other = await save(nl, 'NL', { ...proxyTo('IT'), documentId, updatedAt });
    expect(other).toMatchObject({ isToSign: true, document: null });
  });

  it('gives a letter to sign with the place and the days of the assembly', async () => {
    const letter = async (client: ApiClient, query = '') => {
      const response = await bundle.app.request(`/api/v1/delegations/${eventId}/letter?${query}`, {
        headers: { cookie: client.cookie ?? '' },
      });
      expect(response.status).toBe(200);
      return docxText(await response.arrayBuffer());
    };
    const days = { startsOn: '2027-01-12', endsOn: '2027-01-14' };
    const event = { name: 'eGA January 2027', place: 'Amsterdam, Netherlands (online)' };
    await expectOk(admin('PUT', `/events/${eventId}`, { ...event, ...days }));

    const own = await letter(nl, `organisationId=${no.NL}&voterId=delegate_nl`);
    expect(own).toContain('eGA January 2027 - National Organisation Vote Delegation');
    expect(own).toContain('to be held in Amsterdam, Netherlands (online) on 12–14 January 2027 or');
    expect(own).toContain('On behalf of ESN Netherlands');
    expect(own).toContain('Whole event');
    const proxy = await letter(nl, `organisationId=${no.NL}&proxyOrganisationId=${no.IT}`);
    expect(proxy).toContain('The Voting Delegate of ESN Italy');

    // The team can send around an empty one. What nobody filled in yet is a line to write on.
    await expectOk(
      admin('PUT', `/events/${eventId}`, { ...event, place: '', startsOn: null, endsOn: null }),
    );
    const empty = await letter(admin);
    expect(empty).toMatch(/to be held in _+ on _+ or/);
    expect(empty).toMatch(/On behalf of ESN _+/);
    expect(empty).not.toMatch(/\{\{|Whole event/);
  });

  it('is signed in the app by the legal representative, and only then confirmed', async () => {
    const sent = await save(nl, 'NL', votingDelegate('delegate_nl', 'restricted_user'));
    expect(sent).toMatchObject({ status: 'SUBMITTED', isToSign: true, document: null });
    expect(sent.statement).toContain('I sign this as the legal representative of Netherlands.');
    expect(sent.statement).toContain('delegate_nl');
    expect((await list(admin)).delegations[0]).toMatchObject({ isToSign: true, statement: null });
    const review = { decision: 'CONFIRM', updatedAt: sent.updatedAt };
    expect(await codeOf(admin('POST', `/delegations/${sent.id}/review`, review))).toBe(
      'NOT_SIGNED',
    );

    const signature = {
      statement: sent.statement,
      isLegalRepresentative: true,
      name: 'Łucja Ağaoğlu-Ґалина',
    };
    const trySign = (client: ApiClient, changes: object = {}) =>
      client<DelegationDto & ErrorBody>('POST', `/delegations/${sent.id}/signature`, {
        ...signature,
        ...changes,
      });
    expect((await trySign(it_)).status).toBe(403);
    expect((await trySign(admin)).status).toBe(403);
    expect((await trySign(nl, { isLegalRepresentative: false })).status).toBe(400);
    expect((await trySign(nl, { name: 'Nora\nAccount: somebody else' })).status).toBe(400);
    expect(await codeOf(trySign(nl, { statement: 'Another text' }))).toBe('DELEGATION_CHANGED');

    expect(await codeOf(trySign(nl, { name: '李明 🎉' }))).toBe('UNKNOWN_LETTERS');

    // Of two clicks at the same time, one counts.
    const results = await Promise.all([trySign(nl), trySign(nl)]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    const [signed] = (await list(nl)).delegations;
    if (!signed?.document) throw new Error('There is no signed letter');
    expect(signed).toMatchObject({ isToSign: false, statement: null, status: 'SUBMITTED' });
    expect(signed.signedBy?.id).toBe('delegate_nl');
    expect(signed.document.url).not.toBeNull();
    const fileUrl = `/media/attachments/${signed.document.id}`;
    expect((await admin('GET', fileUrl)).status).toBe(200);
    expect((await it_('GET', fileUrl)).status).toBe(403);

    // The seal shows a change of one byte.
    const { storageKey } = await bundle.deps.prisma.mediaFile.findUniqueOrThrow({
      where: { id: signed.document.id },
    });
    const pdf = await bundle.deps.storage.getBuffer(storageKey);
    expect(await isSealIntact(pdf)).toBe(true);
    const position = pdf.indexOf('/MediaBox') + 1;
    pdf[position] = (pdf[position] ?? 0) ^ 1;
    expect(await isSealIntact(pdf)).toBe(false);

    expect(await confirm(admin, signed)).toMatchObject({ status: 'CONFIRMED' });

    // After a change, the old signature is gone, also when the old letter is sent along.
    const [confirmed] = (await list(nl)).delegations;
    const changed = await save(nl, 'NL', {
      ...votingDelegate('delegate_nl'),
      documentId: signed.document.id,
      updatedAt: confirmed?.updatedAt ?? '',
    });
    expect(changed).toMatchObject({ isToSign: true, document: null, signedBy: null });
    expect(await codeOf(trySign(nl))).toBe('DELEGATION_CHANGED');
    await startIn(0);
    expect(await codeOf(trySign(nl, { statement: changed.statement }))).toBe('REGISTRATION_CLOSED');
  });

  it('cannot be signed for a voter whose account is gone, and the team can send it back', async () => {
    const sent = await save(nl, 'NL', votingDelegate('delegate_nl'));
    await bundle.deps.prisma.delegation.update({
      where: { id: sent.id },
      data: { votingDelegateId: null },
    });
    const [entry] = (await list(nl)).delegations;
    expect(entry).toMatchObject({ isToSign: true, statement: null, problem: 'NO_VOTER' });
    const review = { decision: 'RETURN', note: 'Choose a voter', updatedAt: entry?.updatedAt };
    const returned = await expectOk(
      admin<DelegationDto>('POST', `/delegations/${sent.id}/review`, review),
    );
    expect(returned).toMatchObject({ status: 'RETURNED', isToSign: false });
  });

  it('keeps one key for the seal, and makes a new one when the secret of the app changed', async () => {
    const { env, prisma } = bundle.deps;
    const [first, second] = await Promise.all([
      loadSeal({ env, prisma }),
      loadSeal({ env, prisma }),
    ]);
    expect(second.certificate).toEqual(first.certificate);
    const stored = await prisma.documentSeal.findUniqueOrThrow({ where: { id: 1 } });
    expect(stored.privateKey).toContain('BEGIN ENCRYPTED PRIVATE KEY');
    const other = await loadSeal({ env: { ...env, SESSION_SECRET: 'x'.repeat(32) }, prisma });
    expect(other.certificate).not.toEqual(first.certificate);
  });

  it('is only for their own organisation, until the day before the assembly', async () => {
    const documentId = await uploadLetter(nl);
    const input = { ...votingDelegate('delegate_nl'), documentId };
    expect((await trySave(nl, 'IT', input)).status).toBe(403);

    await startIn(0);
    expect(await list(nl)).toMatchObject({ isOpen: false });
    expect(await codeOf(trySave(nl, 'NL', input))).toBe('REGISTRATION_CLOSED');
    await startIn(1);
    expect((await trySave(nl, 'NL', input)).status).toBe(200);

    // The team can still enter what came on paper, and then it counts at once.
    await startIn(0);
    expect((await save(admin, 'IT', votingDelegate('delegate_it'))).status).toBe('CONFIRMED');
  });

  it('refuses who may not represent an organisation', async () => {
    for (const id of ['ga_secretary', 'board_member']) {
      expect(await codeOf(trySave(admin, 'NL', votingDelegate(id)))).toBe('MAY_NOT_REPRESENT');
      expect(await codeOf(trySave(admin, 'NL', { delegateIds: [], proxyUserId: id }))).toBe(
        'MAY_NOT_REPRESENT',
      );
    }
    expect(await codeOf(trySave(admin, 'NL', votingDelegate('nobody')))).toBe('USER_NOT_FOUND');
    await save(admin, 'NL', votingDelegate('delegate_nl'));
    expect(await codeOf(trySave(admin, 'IT', votingDelegate('delegate_nl')))).toBe(
      'DELEGATE_ELSEWHERE',
    );
    expect(await codeOf(trySave(admin, 'IT', proxyTo('IT')))).toBe('INVALID_PROXY');
  });

  it('shows a proxy to who gives and who holds it, without the letter', async () => {
    await save(admin, 'NL', votingDelegate('delegate_nl'));
    await save(admin, 'IT', proxyTo('NL'));
    await save(admin, 'ES', votingDelegate('restricted_user'));
    const seenBy = async (client: ApiClient) =>
      (await list(client)).delegations.map((entry) => entry.organisation.code);
    expect(await seenBy(nl)).toEqual(['IT', 'NL']);
    expect(await seenBy(it_)).toEqual(['IT']);
    expect(await seenBy(await apiAs(bundle, 'opp_mgr'))).toEqual([]);
  });

  it('counts a proxy only after its holder accepted it, also when the team entered it', async () => {
    const newsOf = async (userId: string) =>
      (
        await bundle.deps.prisma.notification.findMany({
          where: { userId, targetType: 'delegation' },
          orderBy: { createdAt: 'asc' },
        })
      ).map(({ event, title }) => ({ event, title }));
    const asked = { event: 'delegation.proxyAsked', title: 'Italy, GA' };
    const answer = (client: ApiClient, id: string, choice: string) =>
      client<DelegationDto & ErrorBody>('POST', `/delegations/${id}/proxy-answer`, {
        answer: choice,
      });
    await bundle.deps.prisma.user.updateMany({ data: { lastLoginAt: new Date() } });

    // The Netherlands has not registered yet, so its board is asked, and nobody else from there.
    const sent = await save(it_, 'IT', proxyTo('NL'));
    expect(sent).toMatchObject({ problem: 'PROXY_NOT_ANSWERED', voter: null });
    expect(await newsOf('delegate_nl')).toEqual([asked]);
    expect(await newsOf('dashboard_mgr')).toEqual([]);
    expect(bundle.jobQueue.emailJobs.at(-1)).toMatchObject({
      to: 'delegate.nl@esn.nl',
      templateKey: 'notify-proxy-asked',
      variables: { detail: 'Italy', title: 'GA' },
    });
    const [seen] = (await list(nl)).delegations;
    expect(seen).toMatchObject({ id: sent.id, canAnswerProxy: true, canEdit: false });
    expect((await answer(it_, sent.id, 'ACCEPTED')).status).toBe(403);
    expect((await answer(admin, sent.id, 'ACCEPTED')).status).toBe(403);

    // No: it goes back to Italy, who can ask somebody else, also a person without any role.
    expect((await answer(nl, sent.id, 'DECLINED')).body).toMatchObject({
      status: 'RETURNED',
      problem: 'PROXY_DECLINED',
    });
    expect(await codeOf(answer(nl, sent.id, 'ACCEPTED'))).toBe('DELEGATION_CHANGED');
    expect(await newsOf('delegate_it')).toEqual([
      { event: 'delegation.proxyDeclined', title: 'Italy, GA' },
    ]);
    const updatedAt = async () => (await list(it_)).delegations[0]?.updatedAt ?? '';
    const toPerson = { delegateIds: [], proxyUserId: 'opp_mgr' };
    await save(it_, 'IT', { ...toPerson, updatedAt: await updatedAt() });
    expect(await newsOf('delegate_it')).toEqual([]);
    expect(await newsOf('delegate_nl')).toEqual([]);
    expect(await newsOf('opp_mgr')).toEqual([asked]);
    expect((await list(nl)).delegations).toEqual([]);

    // The team enters the letter. The answer is still needed.
    await save(admin, 'IT', { ...toPerson, updatedAt: await updatedAt() });
    expect((await list(admin)).delegations[0]).toMatchObject({
      status: 'CONFIRMED',
      problem: 'PROXY_NOT_ANSWERED',
    });
    const voterOfItaly = async () =>
      (await confirmedVoters(bundle.deps.prisma, eventId)).get('IT')?.userId;
    expect(await voterOfItaly()).toBeNull();
    // Also on the day itself, when nobody can register any more.
    await startIn(0);
    const person = await apiAs(bundle, 'opp_mgr');
    const accepted = await acceptProxy(person, sent);
    expect(accepted).toMatchObject({ problem: null, canAnswerProxy: false });
    expect(accepted.proxyAcceptedBy?.id).toBe('opp_mgr');
    expect(await voterOfItaly()).toBe('opp_mgr');

    // Another change keeps the answer, and another holder is asked again.
    const input = { ...toPerson, delegateIds: ['delegate_it'] };
    expect(await save(admin, 'IT', { ...input, updatedAt: await updatedAt() })).toMatchObject({
      problem: null,
    });
    expect(
      await save(admin, 'IT', { ...proxyTo('NL'), updatedAt: await updatedAt() }),
    ).toMatchObject({ problem: 'PROXY_NOT_ANSWERED', proxyAcceptedAt: null });
  });

  it('asks who becomes Voting Delegate later, and tells the board when it was too late', async () => {
    const newsOf = (userId: string) =>
      bundle.deps.prisma.notification.findMany({ where: { userId }, select: { event: true } });
    await bundle.deps.prisma.user.updateMany({ data: { lastLoginAt: new Date() } });
    // An administrator from Germany may answer for it without any role, so they are asked too.
    await bundle.deps.prisma.user.update({
      where: { id: 'opp_mgr' },
      data: { isAdmin: true, country: 'Germany', sectionCode: 'DE-TEST-1' },
    });
    const { id } = await save(admin, 'IT', proxyTo('DE'));
    expect(await newsOf('opp_mgr')).toEqual([{ event: 'delegation.proxyAsked' }]);
    expect(await newsOf('restricted_user')).toEqual([]);
    await save(admin, 'DE', votingDelegate('restricted_user'));
    expect(await newsOf('restricted_user')).toEqual([{ event: 'delegation.proxyAsked' }]);

    await startIn(0);
    const holder = await apiAs(bundle, 'restricted_user');
    await expectOk(holder('POST', `/delegations/${id}/proxy-answer`, { answer: 'DECLINED' }));
    // The team entered it, but the board has to know.
    expect(await newsOf('delegate_it')).toEqual([{ event: 'delegation.proxyDeclined' }]);
    expect(bundle.jobQueue.emailJobs).toContainEqual(
      expect.objectContaining({
        to: 'delegate.it@esn.it',
        variables: expect.objectContaining({ detail: expect.stringContaining('ask the GA team') }),
      }),
    );
  });

  it('gives the seats of a vote and a roll call to who was confirmed', async () => {
    await save(admin, 'NL', votingDelegate('delegate_nl'));
    await acceptProxy(nl, await save(admin, 'IT', proxyTo('NL')));
    await acceptProxy(it_, await save(admin, 'ES', proxyTo('IT')));
    const seats = [
      { voterIdentifier: 'NL', label: 'Netherlands', holderUserId: 'delegate_it' },
      { voterIdentifier: 'IT', label: 'Italy' },
      { voterIdentifier: 'ES', label: 'Spain' },
      { voterIdentifier: 'XX', label: 'Not an NO' },
    ];
    const alone = await createVote(admin, { seats, start: false });
    // Without an event there is nothing to compare with.
    expect(await expectOk(admin('GET', `/seat-lists/${alone.id}/registered-voters`))).toEqual({
      changes: [],
      missing: [],
      proxies: [],
    });

    const vote = await createVote(admin, { eventId, seats });
    const rollCall = await createVote(admin, { eventId, type: 'ROLL_CALL' });
    const url = `/seat-lists/${eventId}/registered-voters`;
    const plan = await expectOk(admin<RegisteredVotersDto>('GET', url));
    expect(plan.changes).toMatchObject([
      { label: 'Netherlands', newHolderUserId: 'delegate_nl', proxyHolder: null },
      { label: 'Italy', newHolderUserId: 'delegate_nl', proxyHolder: 'Netherlands' },
    ]);
    // Italy cannot pass the vote of Spain on.
    expect(plan.missing).toEqual(['Spain']);
    expect(await expectOk(admin('POST', url))).toEqual({
      changes: [],
      missing: ['Spain'],
      proxies: [{ voterIdentifier: 'IT', proxyHolder: 'Netherlands' }],
    });

    // Also where voting is already open
    for (const { id } of [vote, rollCall]) {
      const after = await expectOk(admin<VotingSessionDto>('GET', `/voting-sessions/${id}`));
      expect(after.tickets.map((seat) => seat.holderUserId)).toEqual([
        'delegate_nl',
        'delegate_nl',
        null,
        null,
      ]);
    }
    const history = await expectOk(
      admin<{ changes: unknown[] }>(
        'GET',
        `/seat-lists/${eventId}/seats/${seatOf(vote, 'IT')}/history`,
      ),
    );
    expect(history.changes).toMatchObject([
      { newHolderUserId: 'delegate_nl', changedByUserId: 'admin', reason: 'Proxy: Netherlands' },
    ]);
  });

  it('gives the new seat of an organisation to who was confirmed', async () => {
    await save(admin, 'NL', votingDelegate('delegate_nl'));
    await acceptProxy(nl, await save(admin, 'IT', proxyTo('NL')));
    const { seats } = await expectOk(
      admin<SeatListDto>('POST', `/seat-lists/${eventId}/from-organisations`),
    );
    const holders = Object.fromEntries(
      seats.map((seat) => [seat.voterIdentifier, seat.holderUserId]),
    );
    expect(holders).toMatchObject({ NL: 'delegate_nl', IT: 'delegate_nl', DE: null });
  });

  it('counts the own vote of a proxy holder and both proxies, each with its own choice', async () => {
    Object.assign(no, await createOrganisations(bundle, { PT: 'Portugal', EE: 'Estonia' }));
    await save(admin, 'ES', votingDelegate('proxy_es', 'rep_es'));
    const [holder, colleague] = await Promise.all([
      apiAs(bundle, 'proxy_es'),
      apiAs(bundle, 'rep_es'),
    ]);
    await acceptProxy(holder, await save(admin, 'PT', proxyTo('ES')));
    await acceptProxy(holder, await save(admin, 'EE', proxyTo('ES')));
    await save(admin, 'DE', votingDelegate('voter_de', 'rep_de'));
    const seats = [
      { voterIdentifier: 'ES', label: 'Spain', weight: 5 },
      { voterIdentifier: 'PT', label: 'Portugal', weight: 3 },
      { voterIdentifier: 'EE', label: 'Estonia', weight: 1 },
      { voterIdentifier: 'DE', label: 'Germany', weight: 4 },
    ];
    const { id } = await createVote(admin, { eventId, seats, isWeighted: true, start: false });
    const url = `/voting-sessions/${id}`;
    await expectOk(admin('POST', `/seat-lists/${eventId}/registered-voters`));
    await expectOk(admin('POST', `${url}/start`, { endsAt: inMinutes(30) }));

    const vote = await expectOk(holder<VotingSessionDto>('GET', url));
    expect(vote.tickets.map((seat) => seat.label).sort()).toEqual(['Estonia', 'Portugal', 'Spain']);
    const cast = (client: ApiClient, code: string, option: number) =>
      client('POST', `${url}/vote`, {
        ticketId: seatOf(vote, code),
        idempotencyKey: `vote-of-${code}`,
        choices: choicesFor(vote, option),
      });
    // Being from the same country is not enough
    expect((await cast(colleague, 'PT', 0)).status).toBe(403);
    await expectOk(cast(holder, 'ES', 0));
    await expectOk(cast(holder, 'PT', 1));
    await expectOk(cast(holder, 'EE', 0));

    await expectOk(admin('POST', `${url}/stop`));
    await expectOk(admin('POST', `${url}/publish-results`));
    const results = await expectOk(colleague<VotingResultsDto>('GET', `${url}/results`));
    expect(results.ballots[0]?.options).toMatchObject([
      { label: 'Approve', weight: 6 },
      { label: 'Reject', weight: 3 },
    ]);
    // It is a secret vote: the result names neither the holder nor the countries
    expect(JSON.stringify(results)).not.toMatch(/proxy_es|Paula|Portugal/);
  });

  it('does not use what the team has not confirmed yet', async () => {
    const documentId = await uploadLetter(nl);
    const sent = await save(nl, 'NL', { ...votingDelegate('delegate_nl'), documentId });
    await createVote(admin, {
      eventId,
      seats: [{ voterIdentifier: 'NL', label: 'Netherlands' }],
      start: false,
    });
    const url = `/seat-lists/${eventId}/registered-voters`;
    expect(await expectOk(admin('GET', url))).toMatchObject({
      changes: [],
      missing: ['Netherlands'],
    });
    await confirm(admin, sent);
    expect((await expectOk(admin<RegisteredVotersDto>('GET', url))).changes).toHaveLength(1);
  });

  it('keeps the event and the organisation while there is a registration', async () => {
    const { id } = await save(admin, 'NL', votingDelegate('delegate_nl'));
    expect((await admin('DELETE', `/events/${eventId}`)).status).toBe(409);
    expect(await codeOf(admin('DELETE', `/national-organisations/${no.NL}`))).toBe(
      'ORGANISATION_IN_USE',
    );
    expect((await admin('DELETE', `/delegations/${id}`)).status).toBe(204);
    expect((await admin('DELETE', `/national-organisations/${no.NL}`)).status).toBe(204);
  });

  it('finds people who have signed in, without their e-mail address', async () => {
    const find = async () =>
      (
        await expectOk(
          nl<{ users: UserSummaryDto[] }>('GET', '/delegations/people?search=delegate_it'),
        )
      ).users;
    expect(await find()).toEqual([]);
    await bundle.deps.prisma.user.update({
      where: { id: 'delegate_it' },
      data: { lastLoginAt: new Date() },
    });
    const [found] = await find();
    expect(found?.id).toBe('delegate_it');
    expect(found).not.toHaveProperty('email');
  });
});
