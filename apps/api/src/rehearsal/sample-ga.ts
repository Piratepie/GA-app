import type {
  AdminConfiguration,
  AgendaDto,
  AnswerProxyInput,
  BallotInput,
  CreateTopicPayload,
  CreateVotingSessionPayload,
  DelegationListDto,
  ProposalDto,
  SaveDelegationPayload,
  SubmitProposalPayload,
} from '@ga-app/shared';
import { ensureDefaults } from '../core/db/defaults.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import type { AppDeps } from '../types.js';
import {
  CHAIR_ID,
  emailOf,
  PRACTICE_ORGANISATIONS,
  PRACTICE_PEOPLE,
  PRACTICE_SEATS,
  type PracticeSeat,
  SCRUTINEER_ID,
} from './people.js';
import { asPerson, type PracticeCall, type PracticeRequest } from './practice-client.js';

/** Fills an empty practice database: the people, a short GA to lead, and the real settings. */
export async function createSampleGa(
  deps: AppDeps,
  request: PracticeRequest,
  real: PrismaClient,
): Promise<void> {
  await ensureDefaults(deps.prisma);
  await addPeople(deps.prisma);
  await asPerson(deps, request, CHAIR_ID, prepareGa);
  const proxies = PRACTICE_SEATS.filter((seat) => seat.label.endsWith('(proxy)'));
  for (const holder of new Set(proxies.map((seat) => seat.holderUserId))) {
    if (holder) await asPerson(deps, request, holder, acceptProxies);
  }
  // Last, because a part of the app that is switched off could not be filled
  await copySettings(real, deps.prisma);
}

async function addPeople(prisma: PrismaClient): Promise<void> {
  await prisma.user.createMany({
    data: PRACTICE_PEOPLE.map((person) => ({
      id: person.id,
      email: emailOf(person),
      firstName: person.firstName,
      lastName: person.lastName,
      roles: [person.esnRole],
      section: person.section,
      country: person.country,
      isAdmin: person.kind === 'CHAIR',
      // Seats can only be given to people who signed in before
      lastLoginAt: new Date(),
    })),
  });
  await prisma.nationalOrganisation.createMany({
    data: PRACTICE_ORGANISATIONS.map(({ code, name, votes }) => ({
      code,
      name,
      sectionCount: votes,
    })),
  });
}

/** Majorities, switched-off parts and permission roles are the real ones; people never are. */
async function copySettings(real: PrismaClient, practice: PrismaClient): Promise<void> {
  const settings = await real.appConfiguration.findUnique({ where: { id: 1 } });
  if (settings) {
    // The logos are files of the real app
    const { id, appLogoMediaId: _logo, appLogoDarkMediaId: _darkLogo, ...copied } = settings;
    await practice.appConfiguration.update({
      where: { id },
      data: {
        ...copied,
        // A practice GA must not send anything to the phones of real people
        hidePush: true,
        roleMapping: copied.roleMapping as Prisma.InputJsonValue,
        majorities: copied.majorities as Prisma.InputJsonValue,
        gaRules: copied.gaRules as Prisma.InputJsonValue,
        // Only the practice chair leads the practice GA, although the scrutineer is in the team too
        gaCtAreAdministrators: false,
        allowedCountries: [],
        allowedSections: [],
      },
    });
  }
  const roles = await real.permissionRole.findMany();
  await practice.permissionRole.deleteMany();
  await practice.permissionRole.createMany({ data: roles });
  await practice.permissionRole.create({
    data: {
      name: 'Practice scrutineer',
      description: 'Lets the other practice delegates vote, check in and ask questions.',
      permissions: ['rehearsal.manage'],
      members: { create: { userId: SCRUTINEER_ID } },
    },
  });
}

/** Organisations without people of their own give a proxy; the one with a guest does not register. */
async function registerDelegates(call: PracticeCall, eventId: string): Promise<void> {
  const { organisations } = await call<DelegationListDto>('GET', `/delegations?eventId=${eventId}`);
  for (const { id, name } of organisations) {
    const people = PRACTICE_PEOPLE.filter(
      ({ kind, country }) => country === name && (kind === 'DELEGATE' || kind === 'REPRESENTATIVE'),
    );
    const voter = people.find(({ kind }) => kind === 'DELEGATE');
    const proxy = PRACTICE_SEATS.find((seat) => seat.label === `${name} (proxy)`);
    if (!voter && !proxy) continue;
    await call('PUT', `/delegations/${eventId}/${id}`, {
      delegateIds: people.map((person) => person.id),
      votingDelegateId: voter?.id ?? null,
      proxyUserId: proxy?.holderUserId ?? null,
    } satisfies SaveDelegationPayload);
  }
}

async function acceptProxies(call: PracticeCall): Promise<void> {
  const { delegations } = await call<DelegationListDto>('GET', '/delegations');
  for (const { id, canAnswerProxy } of delegations) {
    if (canAnswerProxy) {
      await call('POST', `/delegations/${id}/proxy-answer`, {
        answer: 'ACCEPTED',
      } satisfies AnswerProxyInput);
    }
  }
}

const APPROVE_OR_REJECT = { isApproval: true, options: ['Approve', 'Reject'] };

async function prepareGa(call: PracticeCall): Promise<void> {
  const { gaRules } = await call<AdminConfiguration>('GET', '/configurations');
  const published = new Date(Date.now() - 60_000).toISOString();
  const event = await call<{ id: string }>('POST', '/events', {
    name: 'Practice GA',
    startsOn: published.slice(0, 10),
  });
  await registerDelegates(call, event.id);
  const category = await call<{ id: string }>('POST', '/categories', {
    name: 'Practice',
    color: 'ESNorange',
  });

  const addVote = async (
    vote: Pick<CreateVotingSessionPayload, 'name' | 'description' | 'type' | 'quorumRule'>,
    ballots: BallotInput[],
    seats: readonly PracticeSeat[] = PRACTICE_SEATS,
  ): Promise<string> => {
    const { id } = await call<{ id: string }>('POST', '/voting-sessions', {
      ...vote,
      isWeighted: true,
      eventId: event.id,
      publishedSince: published,
      scrutineers: [SCRUTINEER_ID],
    } satisfies CreateVotingSessionPayload);
    if (ballots.length > 0) await call('PUT', `/voting-sessions/${id}/ballots`, { ballots });
    await call('POST', `/voting-sessions/${id}/voters`, { voters: seats });
    return id;
  };

  const rollCall = await addVote(
    {
      name: 'Roll call',
      description: 'Check who is present before the first vote.',
      type: 'ROLL_CALL',
    },
    [],
  );
  const showOfHands = await addVote(
    { name: 'Approval of the agenda', description: 'A show of hands.', type: 'IMMEDIATE' },
    [
      {
        text: 'Approve the agenda?',
        majorityType: gaRules.internalRulesMajority,
        ...APPROVE_OR_REJECT,
      },
    ],
  );
  const budget = await addVote(
    {
      name: 'Practice budget',
      description: 'A secret vote. Nobody can see who chose what.',
      type: 'FORM_SECRET',
    },
    [
      {
        text: 'Approve the practice budget?',
        majorityType: gaRules.internalRulesMajority,
        ...APPROVE_OR_REJECT,
      },
      {
        text: 'Where should the next practice GA take place?',
        majorityType: gaRules.otherMajority,
        isApproval: false,
        options: ['Atlantis', 'Camelot', 'Moonbase'],
      },
    ],
  );
  const statutes = await addVote(
    {
      name: 'Practice change of the Statutes',
      description: 'A public vote that needs more than half of the members to be present.',
      type: 'FORM_PUBLIC',
      quorumRule: 'HALF_OF_SEATS',
    },
    [{ text: 'Approve the change?', majorityType: gaRules.statutesMajority, ...APPROVE_OR_REJECT }],
  );

  const wall = await call<{ id: string }>('POST', '/topics', {
    type: 'LIVE',
    name: 'Questions to the practice board',
    content: '<p>Open this topic when the plenary gets to it.</p>',
    categoryId: category.id,
    eventId: event.id,
    publishedSince: published,
    opensByHand: true,
    mustBeSigned: false,
    appreciations: true,
    subjects: [{ type: 'USER', userId: CHAIR_ID }],
  } satisfies CreateTopicPayload);

  const proposal = await call<ProposalDto>('POST', '/proposals', {
    eventId: event.id,
    kind: 'STATUTES',
    title: 'Longer breaks',
    rationale: 'Nobody can finish a coffee in ten minutes.',
    currentText: 'A break takes at least ten minutes.',
    proposedText: 'A break takes at least twenty minutes.',
    proposerName: 'Moonbase',
  } satisfies SubmitProposalPayload);
  await call('POST', `/proposals/${proposal.id}/review`, {
    decision: 'PUBLISH',
    updatedAt: proposal.updatedAt,
  });
  await call('PUT', `/proposals/${proposal.id}/decision`, { votingSessionId: statutes });

  const items: Array<{
    title: string;
    minutes: number;
    startsAt?: string;
    topicId?: string;
    votingSessionId?: string;
    proposalId?: string;
  }> = [
    {
      title: 'Opening and roll call',
      startsAt: new Date().toISOString(),
      minutes: 15,
      votingSessionId: rollCall,
    },
    { title: 'Approval of the agenda', minutes: 5, votingSessionId: showOfHands },
    { title: 'Questions to the board', minutes: 20, topicId: wall.id },
    { title: 'Vote on the practice budget', minutes: 15, votingSessionId: budget },
    {
      title: 'Vote on a change of the Statutes',
      minutes: 15,
      votingSessionId: statutes,
      proposalId: proposal.id,
    },
    { title: 'Closing', minutes: 5 },
  ];
  for (const item of items) await call<AgendaDto>('POST', `/agenda/${event.id}/items`, item);
  await call('PUT', `/agenda/${event.id}`, { isPublished: true });
}
