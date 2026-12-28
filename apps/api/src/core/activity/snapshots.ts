import {
  type Majority,
  MajoritySchema,
  parseGaRules,
  parseMajorities,
  VotingWeightRowSchema,
} from '@ga-app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { describeMajority } from '../majority.js';
import type { Values } from './diff.js';

/** What the log may know about a thing. */
export interface Snapshot {
  label: string;
  /** Usernames of the people it is about */
  people?: string[];
  /** Usernames in the values, who are only involved when their own entry changes */
  mayMention?: string[];
  values?: Values;
  /** Somebody wrote this without their name. The log must never help to find out who. */
  isAnonymous?: boolean;
}
export type Loader = (prisma: PrismaClient, id: string) => Promise<Snapshot | null>;

/*
 * Each loader names the fields it reads. A new field is only in the log once somebody adds it
 * here, so that a secret never gets in by accident. Never add: what was chosen in a secret vote,
 * how far a vote is, guest codes, the secret of a check-in code, IP addresses, e-mail addresses,
 * the text of applications and messages, or the author of an anonymous message.
 */

const ids = (rows: ReadonlyArray<{ userId: string }>): string[] =>
  rows.map((row) => row.userId).sort();

/** For a list where only the author and the text matter. */
const quote = (text: string): string => (text.length > 100 ? `${text.slice(0, 100)}…` : text);

const loadAccess = async (prisma: PrismaClient) => {
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { isAdmin: true },
        { isDashboardManager: true },
        { isOpportunitiesManager: true },
        { isBanned: true },
      ],
    },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      isAdmin: true,
      isDashboardManager: true,
      isOpportunitiesManager: true,
      isBanned: true,
    },
  });
  const having = (flag: Exclude<keyof (typeof users)[number], 'id'>) =>
    users.filter((user) => user[flag]).map((user) => user.id);
  return {
    administrators: having('isAdmin'),
    dashboardManagers: having('isDashboardManager'),
    opportunitiesManagers: having('isOpportunitiesManager'),
    bannedUsers: having('isBanned'),
  };
};

export const access: Loader = async (prisma) => ({
  label: '',
  values: await loadAccess(prisma),
});

const majorityText = (majority: Majority) => `${majority.name}: ${describeMajority(majority)}`;

export const settings: Loader = async (prisma) => {
  const config = await prisma.appConfiguration.findUnique({ where: { id: 1 } });
  if (!config) return null;
  // Nothing in this table is secret, so new settings are in the log without any work.
  const { id: _id, updatedAt: _updatedAt, personalDataNoticeSentAt: _, ...values } = config;
  return {
    label: '',
    values: {
      ...values,
      gaRules: parseGaRules(config.gaRules),
      majorities: parseMajorities(config.majorities).map(majorityText),
    } as Values,
  };
};

export const role: Loader = async (prisma, id) => {
  const row = await prisma.permissionRole.findUnique({ where: { id }, include: { members: true } });
  if (!row) return null;
  const { name, description, permissions, esnRoles } = row;
  const members = ids(row.members);
  return {
    label: name,
    mayMention: members,
    values: {
      name,
      description,
      permissions: [...permissions].sort(),
      esnRoles: [...esnRoles].sort(),
      members,
    },
  };
};

export const category: Loader = async (prisma, id) => {
  const row = await prisma.category.findUnique({
    where: { id },
    select: { name: true, color: true },
  });
  return row && { label: row.name, values: row };
};

export const event: Loader = async (prisma, id) => {
  const row = await prisma.gaEvent.findUnique({
    where: { id },
    select: { name: true, startsOn: true },
  });
  return row && { label: row.name, values: row };
};

export const badge: Loader = async (prisma, id) => {
  const row = await prisma.badge.findUnique({
    where: { id },
    select: { name: true, description: true, imageMediaId: true, goal: true, isAutomatic: true },
  });
  return row && { label: row.name, values: row };
};

export const communication: Loader = async (prisma, id) => {
  const row = await prisma.communication.findUnique({
    where: { id },
    select: {
      name: true,
      brief: true,
      content: true,
      date: true,
      authorName: true,
      isPinned: true,
      isDraft: true,
      notifyScheduledAt: true,
    },
  });
  return row && { label: row.name, values: row };
};

export const usefulLink: Loader = async (prisma, id) => {
  const row = await prisma.usefulLink.findUnique({
    where: { id },
    select: { name: true, url: true },
  });
  return row && { label: row.name, values: row };
};

export const agenda: Loader = async (prisma, eventId) => {
  const row = await prisma.gaEvent.findUnique({
    where: { id: eventId },
    select: {
      name: true,
      agendaItems: { orderBy: { sortOrder: 'asc' }, select: { title: true } },
      agendaPublications: { orderBy: { publishedAt: 'asc' }, select: { stage: true } },
      agenda: {
        select: {
          isPublished: true,
          isListOpen: true,
          speakingSeconds: true,
          streamUrl: true,
          currentItem: { select: { title: true } },
        },
      },
    },
  });
  if (!row) return null;
  const { currentItem, ...state } = row.agenda ?? {};
  return {
    label: row.name,
    values: {
      ...state,
      currentItem: currentItem?.title,
      items: row.agendaItems.map((item) => item.title),
      publications: row.agendaPublications.map((publication) => publication.stage),
    },
  };
};

export const agendaItem: Loader = async (prisma, id) => {
  const row = await prisma.agendaItem.findUnique({
    where: { id },
    select: {
      title: true,
      description: true,
      context: true,
      startsAt: true,
      minutes: true,
      proposal: { select: { title: true } },
      topic: { select: { name: true } },
      votingSession: { select: { name: true } },
    },
  });
  if (!row) return null;
  const { proposal, topic: linkedTopic, votingSession, ...values } = row;
  return {
    label: row.title,
    values: {
      ...values,
      proposal: proposal?.title,
      topic: linkedTopic?.name,
      votingSession: votingSession?.name,
    },
  };
};

export const speaker: Loader = async (prisma, id) => {
  const row = await prisma.speakerRequest.findUnique({
    where: { id },
    select: { userId: true, guestName: true, item: { select: { title: true } } },
  });
  if (!row) return null;
  return {
    label: row.guestName ? `${row.item.title}: ${row.guestName}` : row.item.title,
    people: row.userId ? [row.userId] : [],
  };
};

export const proposal: Loader = async (prisma, id) => {
  const row = await prisma.proposal.findUnique({
    where: { id },
    select: {
      title: true,
      rationale: true,
      currentText: true,
      proposedText: true,
      proposerName: true,
      status: true,
      reviewNote: true,
      outcome: true,
      votingSession: { select: { name: true } },
      submittedById: true,
    },
  });
  if (!row) return null;
  const { submittedById, votingSession, ...values } = row;
  return {
    label: row.title,
    people: [submittedById],
    values: { ...values, votingSession: votingSession?.name },
  };
};

export const topic: Loader = async (prisma, id) => {
  const row = await prisma.topic.findUnique({
    where: { id },
    select: {
      name: true,
      type: true,
      content: true,
      publishedSince: true,
      willOpenAt: true,
      willCloseAt: true,
      rolesAbleToInteract: true,
      acceptAnswersUntil: true,
      mustBeSigned: true,
      appreciations: true,
      shouldBeLiveAt: true,
      category: { select: { name: true } },
      event: { select: { name: true } },
      subjects: { orderBy: { sortOrder: 'asc' }, select: { name: true } },
      attachments: { orderBy: { sortOrder: 'asc' }, select: { label: true } },
    },
  });
  return (
    row && {
      label: row.name,
      values: {
        ...row,
        category: row.category.name,
        event: row.event.name,
        subjects: row.subjects.map((subject) => subject.name),
        attachments: row.attachments.map((attachment) => attachment.label),
      },
    }
  );
};

export const question: Loader = async (prisma, id) => {
  const row = await prisma.question.findUnique({
    where: { id },
    select: { summary: true, text: true, authorUserId: true },
  });
  if (!row) return null;
  const { authorUserId, ...values } = row;
  return { label: row.summary, people: [authorUserId], values };
};

export const answer: Loader = async (prisma, id) => {
  const row = await prisma.answer.findUnique({
    where: { id },
    select: { text: true, authorUserId: true, question: { select: { summary: true } } },
  });
  return (
    row && {
      label: row.question.summary,
      people: [row.authorUserId],
      values: { text: row.text },
    }
  );
};

export const message: Loader = async (prisma, id) => {
  const row = await prisma.liveMessage.findUnique({
    where: { id },
    select: { isAnonymous: true, authorUserId: true, topic: { select: { name: true } } },
  });
  return (
    row && {
      label: row.topic.name,
      people: row.isAnonymous ? [] : [row.authorUserId],
      isAnonymous: row.isAnonymous,
    }
  );
};

export const opportunity: Loader = async (prisma, id) => {
  const row = await prisma.opportunity.findUnique({
    where: { id },
    select: {
      name: true,
      content: true,
      publishedSince: true,
      willOpenAt: true,
      willCloseAt: true,
      contactEmail: true,
      managers: { select: { userId: true } },
      attachments: { orderBy: { sortOrder: 'asc' }, select: { label: true } },
    },
  });
  if (!row) return null;
  const managers = ids(row.managers);
  return {
    label: row.name,
    mayMention: managers,
    values: { ...row, managers, attachments: row.attachments.map((file) => file.label) },
  };
};

export const application: Loader = async (prisma, id) => {
  const row = await prisma.application.findUnique({
    where: { id },
    select: { userId: true, status: true, opportunity: { select: { name: true } } },
  });
  return (
    row && {
      label: row.opportunity.name,
      people: [row.userId],
      values: { status: row.status },
    }
  );
};

/** Only for a private file that belongs to an application. */
export const applicationFile: Loader = async (prisma, id) => {
  const row = await prisma.applicationAttachment.findFirst({
    where: { mediaFileId: id, mediaFile: { kind: 'PRIVATE_ATTACHMENT' } },
    select: {
      application: { select: { userId: true, opportunity: { select: { name: true } } } },
    },
  });
  return (
    row && {
      label: row.application.opportunity.name,
      people: [row.application.userId],
    }
  );
};

export const vote: Loader = async (prisma, id) => {
  const row = await prisma.votingSession.findUnique({
    where: { id },
    select: {
      name: true,
      description: true,
      type: true,
      isWeighted: true,
      publishedSince: true,
      willStartAt: true,
      willEndAt: true,
      startsAt: true,
      endsAt: true,
      resultsPublished: true,
      quorumRule: true,
      event: { select: { name: true } },
      scrutineers: { select: { userId: true } },
      helpers: { select: { userId: true, role: { select: { name: true } } } },
      ballots: {
        orderBy: { sortOrder: 'asc' },
        select: {
          text: true,
          majority: true,
          options: {
            where: { isAbstain: false },
            orderBy: { sortOrder: 'asc' },
            select: { label: true },
          },
        },
      },
    },
  });
  if (!row) return null;
  const scrutineers = ids(row.scrutineers);
  return {
    label: row.name,
    mayMention: [...new Set([...scrutineers, ...ids(row.helpers)])],
    values: {
      ...row,
      event: row.event?.name,
      scrutineers,
      helpers: row.helpers.map((helper) => `${helper.userId} (${helper.role.name})`).sort(),
      ballots: row.ballots.map(
        (ballot) =>
          `${quote(ballot.text)} [${majorityText(MajoritySchema.parse(ballot.majority))}] ${ballot.options.map((option) => option.label).join(' / ')}`,
      ),
    },
  };
};

/** The counts somebody typed in. Only for a show of hands: everybody in the room saw those. */
export const handCount: Loader = async (prisma, id) => {
  const session = await prisma.votingSession.findUnique({
    where: { id, type: 'IMMEDIATE' },
    select: {
      name: true,
      resultsPublished: true,
      results: {
        select: {
          totalWeight: true,
          ballot: { select: { text: true } },
          option: { select: { label: true } },
        },
      },
    },
  });
  if (!session) return null;
  return {
    label: session.name,
    values: {
      resultsPublished: session.resultsPublished,
      ...Object.fromEntries(
        session.results.map((result) => [
          `${quote(result.ballot.text)}: ${result.option.label}`,
          result.totalWeight.toString(),
        ]),
      ),
    },
  };
};

/** Who may vote and with which weight. Not who has voted already. */
export const voters: Loader = async (prisma, id) => {
  const session = await prisma.votingSession.findUnique({
    where: { id },
    select: {
      name: true,
      tickets: {
        orderBy: { voterIdentifier: 'asc' },
        select: { voterIdentifier: true, label: true, weight: true, holderUserId: true },
      },
    },
  });
  if (!session) return null;
  return {
    label: session.name,
    mayMention: session.tickets.flatMap((ticket) => ticket.holderUserId ?? []),
    values: {
      voters: session.tickets.map((ticket) =>
        [
          `${ticket.label} (${ticket.voterIdentifier})`,
          `× ${ticket.weight}`,
          ...(ticket.holderUserId ? [ticket.holderUserId] : []),
        ].join(', '),
      ),
    },
  };
};

export const seat: Loader = async (prisma, id) => {
  const row = await prisma.votingTicket.findUnique({
    where: { id },
    select: {
      label: true,
      weight: true,
      holderUserId: true,
      presentAt: true,
      session: { select: { name: true } },
    },
  });
  return (
    row && {
      label: `${row.session.name}: ${row.label}`,
      people: row.holderUserId ? [row.holderUserId] : [],
      values: { holder: row.holderUserId, present: row.presentAt !== null, weight: row.weight },
    }
  );
};

export const organisation: Loader = async (prisma, id) => {
  const row = await prisma.nationalOrganisation.findUnique({
    where: { id },
    select: { code: true, name: true, sectionCount: true, hasVotingRight: true },
  });
  return row && { label: row.name, values: row };
};

/** The whole list, for when many change at once. */
export const organisations: Loader = async (prisma) => {
  const rows = await prisma.nationalOrganisation.findMany({ orderBy: { name: 'asc' } });
  return {
    label: '',
    values: {
      organisations: rows.map(
        (row) =>
          `${row.name} (${row.code}), ${row.sectionCount} × Section${row.hasVotingRight ? '' : ', no vote'}`,
      ),
    },
  };
};

export const region: Loader = async (prisma, id) => {
  const row = await prisma.region.findUnique({
    where: { id },
    include: {
      organisations: { orderBy: { code: 'asc' } },
      coordinators: true,
    },
  });
  if (!row) return null;
  const coordinators = ids(row.coordinators);
  return {
    label: row.name,
    mayMention: coordinators,
    values: {
      name: row.name,
      organisations: row.organisations.map(({ code }) => code),
      coordinators,
    },
  };
};

export const votingWeights: Loader = async (prisma, eventId) => {
  const row = await prisma.gaEvent.findUnique({
    where: { id: eventId },
    select: { name: true, votingWeights: { select: { referenceDate: true, rows: true } } },
  });
  if (!row) return null;
  const rows = VotingWeightRowSchema.array().parse(row.votingWeights?.rows ?? []);
  return {
    label: row.name,
    values: {
      referenceDate: row.votingWeights?.referenceDate,
      votingWeights: rows.map(({ name, weight }) => `${name}: ${weight}`),
    },
  };
};

export const delegation: Loader = async (prisma, id) => {
  const row = await prisma.delegation.findUnique({
    where: { id },
    select: {
      status: true,
      reviewNote: true,
      votingDelegateId: true,
      proxyUserId: true,
      signedAt: true,
      proxyAnswer: true,
      event: { select: { name: true } },
      organisation: { select: { name: true } },
      proxyOrganisation: { select: { name: true } },
      delegates: { select: { userId: true } },
    },
  });
  if (!row) return null;
  const { votingDelegateId, proxyUserId, status, reviewNote } = row;
  const delegates = ids(row.delegates);
  return {
    label: `${row.event.name}: ${row.organisation.name}`,
    mayMention: [...delegates, votingDelegateId, proxyUserId].filter((userId) => userId !== null),
    values: {
      status,
      reviewNote,
      delegates,
      votingDelegate: votingDelegateId,
      proxyOrganisation: row.proxyOrganisation?.name,
      proxyPerson: proxyUserId,
      signedAt: row.signedAt,
      proxyAnswer: row.proxyAnswer,
    },
  };
};

export const startingOrganisation: Loader = async (prisma, eventId) => {
  const row = await prisma.gaEvent.findUnique({
    where: { id: eventId },
    select: {
      name: true,
      startingPicks: {
        orderBy: { pickedAt: 'desc' },
        take: 1,
        select: { name: true, reason: true },
      },
    },
  });
  if (!row) return null;
  const [pick] = row.startingPicks;
  return { label: row.name, values: { organisation: pick?.name, reason: pick?.reason } };
};

/** The register puts where a decision comes from in front of its id, such as `past-`. */
const withoutSource = (id: string): string => id.slice(id.indexOf('-') + 1);

export const pastDecision: Loader = async (prisma, id) => {
  const row = await prisma.pastDecision.findUnique({
    where: { id: withoutSource(id) },
    omit: { id: true, createdAt: true, updatedAt: true },
  });
  return row && { label: row.title, values: row };
};

export const voteInRegister: Loader = async (prisma, id) => {
  const row = await prisma.votingBallot.findUnique({
    where: { id: withoutSource(id) },
    select: { text: true, decisionKind: true, inRegister: true },
  });
  return row && { label: quote(row.text), values: row };
};

export const calendarEntry: Loader = async (prisma, id) => {
  const row = await prisma.calendarEntry.findUnique({
    where: { id },
    select: {
      type: true,
      name: true,
      startsAt: true,
      endsAt: true,
      isAllDay: true,
      location: true,
      description: true,
      target: true,
      action: true,
      notifyScheduledAt: true,
      event: { select: { name: true } },
    },
  });
  return row && { label: row.name, values: { ...row, event: row.event?.name } };
};

/** Without the address: whoever has a secret one can read the whole calendar. */
export const googleCalendar: Loader = async (prisma, id) => {
  const row = await prisma.googleCalendar.findUnique({
    where: { id },
    select: { name: true, type: true },
  });
  return row && { label: row.name, values: row };
};

export const legalDocument: Loader = async (prisma, id) => {
  const row = await prisma.legalDocument.findUnique({
    where: { id },
    select: { title: true, content: true, url: true, isPublished: true },
  });
  return row && { label: row.title, values: row };
};

/** Only the chair may know who proposes to exclude somebody, so the log does not name that kind. */
export const motion: Loader = async (prisma, id) => {
  const row = await prisma.motion.findUnique({
    where: { id },
    select: { kind: true, status: true, item: { select: { title: true } } },
  });
  if (!row) return null;
  const { item, kind, status } = row;
  return {
    label: item?.title ?? '',
    values: { status, ...(kind === 'EXCLUDE' ? {} : { kind }) },
  };
};

export const agendaAmendment: Loader = async (prisma, id) => {
  const row = await prisma.agendaAmendment.findUnique({
    where: { id },
    select: { itemTitle: true, status: true, answer: true, event: { select: { name: true } } },
  });
  if (!row) return null;
  const { itemTitle, event, ...values } = row;
  return { label: itemTitle ?? event.name, values };
};
