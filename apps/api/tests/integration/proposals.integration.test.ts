import type {
  AdminConfiguration,
  AgendaDto,
  PermissionRoleDto,
  ProposalDto,
  ProposalListDto,
} from '@ga-app/shared';
import { DEFAULT_GA_RULES } from '@ga-app/shared';
import { createGaEventRow, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type ApiClient, apiAs } from '../setup/api-client.js';
import { expectOk } from '../setup/expect-ok.js';
import { dayFromNow, PROPOSAL, publishProposal, submitProposal } from '../setup/proposals.js';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

interface ErrorBody {
  error: { code: string };
}

describe('Proposals (PostgreSQL 18)', () => {
  let bundle: TestAppBundle;
  let admin: ApiClient;
  let nl: ApiClient;
  let other: ApiClient;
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
    [admin, nl, other] = (await Promise.all(
      ['admin', 'delegate_nl', 'delegate_it'].map((id) => apiAs(bundle, id)),
    )) as [ApiClient, ApiClient, ApiClient];
    eventId = (await createGaEventRow(pool, { name: 'GA' })).id;
    const { roles } = await expectOk(
      admin<{ roles: PermissionRoleDto[] }>('GET', '/permission-roles'),
    );
    const role = roles.find((entry) => entry.id === 'role-proposers');
    await expectOk(
      admin('PUT', '/permission-roles/role-proposers', {
        name: role?.name,
        permissions: role?.permissions,
        members: ['delegate_nl', 'delegate_it'],
      }),
    );
    await startIn(90);
  });

  const startIn = (days: number) =>
    expectOk(admin('PUT', `/events/${eventId}`, { name: 'GA', startsOn: dayFromNow(days) }));
  const list = (client: ApiClient) =>
    expectOk(client<ProposalListDto>('GET', `/proposals?eventId=${eventId}`));
  const trySubmit = (client: ApiClient, extra: object = {}) =>
    client<ProposalDto & ErrorBody>('POST', '/proposals', { ...PROPOSAL, eventId, ...extra });
  const codeOf = async (result: Promise<{ body: unknown }>) =>
    ((await result).body as ErrorBody).error?.code;

  it('is only for the submitter and the team until it is published', async () => {
    const mine = await submitProposal(nl, { eventId, kind: 'STATUTES' });
    expect(mine).toMatchObject({ status: 'SUBMITTED', reference: null, canEdit: true });
    expect((await list(other)).proposals).toEqual([]);
    expect((await other('GET', `/proposals/${mine.id}`)).status).toBe(404);
    expect((await list(admin)).proposals).toHaveLength(1);

    const published = await publishProposal(admin, mine);
    expect(published).toMatchObject({
      reference: 'P1',
      majority: 'TWO_THIRDS',
      quorumRule: 'HALF_OF_SEATS',
    });
    expect((await list(other)).proposals.map((entry) => entry.reference)).toEqual(['P1']);
    expect(await codeOf(nl('PUT', `/proposals/${mine.id}`, PROPOSAL))).toBe('PROPOSAL_CHANGED');
  });

  it('keeps the deadlines of the settings, for submitters but not for the team', async () => {
    expect((await list(nl)).deadlines[1]).toEqual({
      type: 'GENERAL',
      submitBy: dayFromNow(90 - 31),
      publishBy: dayFromNow(90 - 30),
      isOpen: true,
    });
    const proposal = await publishProposal(admin, await submitProposal(nl, { eventId }));

    await startIn(20);
    expect((await trySubmit(nl)).body.error.code).toBe('PROPOSAL_DEADLINE_PASSED');
    expect((await trySubmit(admin, { proposerName: 'ESN Spain' })).status).toBe(201);
    // An amendment still can
    expect((await trySubmit(other, { parentId: proposal.id })).status).toBe(400);
    const amendment = { parentId: proposal.id, proposedText: 'Documents are sent 35 days before.' };
    expect((await trySubmit(other, amendment)).status).toBe(201);

    const config = await expectOk(admin<AdminConfiguration>('GET', '/configurations'));
    expect(config.gaRules).toEqual(DEFAULT_GA_RULES);
    const { updatedAt, authProviders, appLogoUrl, appLogoDarkUrl, ...input } = config;
    await expectOk(
      admin('PUT', '/configurations', { ...input, gaRules: { ...config.gaRules, submitDays: 10 } }),
    );
    expect((await trySubmit(nl)).status).toBe(201);
    // An older client that does not know the rules leaves them alone
    await expectOk(admin('PUT', '/configurations', { ...input, gaRules: undefined }));
    expect((await trySubmit(nl)).status).toBe(201);
  });

  it('takes nothing while the first day is not known', async () => {
    await expectOk(admin('PUT', `/events/${eventId}`, { name: 'GA', startsOn: null }));
    expect((await list(nl)).deadlines).toEqual([]);
    expect((await trySubmit(nl)).body.error.code).toBe('PROPOSAL_DEADLINE_PASSED');
  });

  it('sends a proposal back, which can then be changed after the deadline', async () => {
    const mine = await submitProposal(nl, { eventId });
    const review = `/proposals/${mine.id}/review`;
    const { updatedAt } = mine;
    expect((await admin('POST', review, { decision: 'RETURN', updatedAt })).status).toBe(400);
    await expectOk(
      admin('POST', review, { decision: 'RETURN', note: 'Name the article', updatedAt }),
    );
    await startIn(1);
    const returned = await expectOk(nl<ProposalDto>('GET', `/proposals/${mine.id}`));
    expect(returned).toMatchObject({
      status: 'RETURNED',
      reviewNote: 'Name the article',
      canEdit: true,
    });
    const again = await expectOk(
      nl<ProposalDto>('PUT', `/proposals/${mine.id}`, { ...PROPOSAL, title: 'Article 37.5' }),
    );
    // Sent in again, and the deadline has passed
    expect(again).toMatchObject({ status: 'SUBMITTED', canEdit: false });
  });

  it('does not publish a text that changed after it was read', async () => {
    const mine = await submitProposal(nl, { eventId });
    await expectOk(nl('PUT', `/proposals/${mine.id}`, { ...PROPOSAL, title: 'Another title' }));
    expect(
      await codeOf(
        admin('POST', `/proposals/${mine.id}/review`, {
          decision: 'PUBLISH',
          updatedAt: mine.updatedAt,
        }),
      ),
    ).toBe('PROPOSAL_CHANGED');
  });

  it('numbers proposals and amendments, also when they are published at the same time', async () => {
    const waiting = await Promise.all(
      ['A', 'B', 'C', 'D'].map((title) => submitProposal(nl, { eventId, title })),
    );
    const published = await Promise.all(waiting.map((entry) => publishProposal(admin, entry)));
    expect(published.map((entry) => entry.reference).sort()).toEqual(['P1', 'P2', 'P3', 'P4']);

    const parent = published.find((entry) => entry.reference === 'P2');
    const amendment = await publishProposal(
      admin,
      await submitProposal(other, { eventId, parentId: parent?.id, proposedText: 'Shorter' }),
    );
    expect(amendment).toMatchObject({
      reference: 'P2-A1',
      currentText: PROPOSAL.proposedText,
      canAmend: false,
      majority: 'SIMPLE',
    });
    expect((await trySubmit(nl, { parentId: amendment.id })).body.error.code).toBe(
      'PROPOSAL_NOT_AMENDABLE',
    );
    const full = await expectOk(nl<ProposalDto>('GET', `/proposals/${parent?.id}`));
    expect(full.amendments.map((entry) => entry.reference)).toEqual(['P2-A1']);
  });

  it('lets nobody submit for the board or for another organisation', async () => {
    expect((await trySubmit(nl, { proposer: 'BOARD' })).status).toBe(403);
    expect((await trySubmit(nl, { proposerName: 'ESN Spain' })).status).toBe(403);
    expect((await submitProposal(nl, { eventId })).proposerName).toBe('Netherlands');
  });

  it('keeps the outcome, and closes the proposal for amendments', async () => {
    const waiting = await submitProposal(nl, { eventId });
    expect(
      await codeOf(admin('PUT', `/proposals/${waiting.id}/decision`, { outcome: 'ADOPTED' })),
    ).toBe('PROPOSAL_NOT_PUBLISHED');
    const { id } = await publishProposal(admin, waiting);
    await expectOk(admin('PUT', `/proposals/${id}/decision`, { outcome: 'ADOPTED' }));
    expect((await trySubmit(other, { parentId: id, proposedText: 'x' })).status).toBe(409);
    expect(await codeOf(nl('POST', `/proposals/${id}/withdraw`))).toBe('PROPOSAL_DECIDED');
    expect(await codeOf(admin('DELETE', `/proposals/${id}`))).toBe('PROPOSAL_PUBLISHED');
    expect(await codeOf(admin('DELETE', `/events/${eventId}`))).toBe('EVENT_IN_USE');
  });

  it('can be put on the agenda, which starts with the speaking time of the settings', async () => {
    const { id } = await submitProposal(nl, { eventId });
    await bundle.prismaHandle.prisma.appConfiguration.update({
      where: { id: 1 },
      data: { gaRules: { speakingSeconds: 120 } },
    });
    const agenda = await expectOk(
      admin<AgendaDto>('POST', `/agenda/${eventId}/items`, { title: 'P1', proposalId: id }),
    );
    expect(agenda.speakingSeconds).toBe(120);
    expect(agenda.items[0]?.proposal).toEqual({ id, name: PROPOSAL.title });
    await expectOk(admin('PUT', `/agenda/${eventId}`, { isPublished: true }));
    const seen = await expectOk(other<AgendaDto>('GET', `/agenda?eventId=${eventId}`));
    expect(seen.items[0]?.proposal).toEqual({ id, name: null });
  });

  it('stays without a name when the submitter is removed', async () => {
    const { id } = await publishProposal(admin, await submitProposal(nl, { eventId }));
    await expectOk(admin('DELETE', '/users/delegate_nl'));
    const left = await expectOk(other<ProposalDto>('GET', `/proposals/${id}`));
    expect(left.submittedBy.id).toBe('#former-member');
    expect(left.proposedText).toBe(PROPOSAL.proposedText);
  });
});
