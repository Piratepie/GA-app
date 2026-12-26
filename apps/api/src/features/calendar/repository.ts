import type { CalendarLinkType, SaveCalendarEntryInput } from '@ga-app/shared';
import { toDate } from '../../core/dates.js';
import { announcementPlan, isAnnouncementDue } from '../../core/mail/announcements.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';

const PUBLISHABLE = { select: { id: true, name: true, publishedSince: true } } as const;

const ENTRY = {
  event: { select: { name: true } },
  links: {
    orderBy: { sortOrder: 'asc' },
    include: {
      opportunity: PUBLISHABLE,
      topic: PUBLISHABLE,
      votingSession: PUBLISHABLE,
      communication: { select: { id: true, name: true, isDraft: true, date: true } },
      proposal: { select: { id: true, title: true, status: true, submittedById: true } },
    },
  },
} as const satisfies Prisma.CalendarEntryInclude;

export type CalendarEntryRow = Prisma.CalendarEntryGetPayload<{ include: typeof ENTRY }>;
export type CalendarLinkRow = CalendarEntryRow['links'][number];

const LINK_COLUMN = {
  OPPORTUNITY: 'opportunityId',
  TOPIC: 'topicId',
  PROPOSAL: 'proposalId',
  VOTE: 'votingSessionId',
  COMMUNICATION: 'communicationId',
} as const satisfies Record<CalendarLinkType, keyof Prisma.CalendarLinkUncheckedCreateInput>;

const GOOGLE_EVENT = {
  calendar: { select: { name: true, type: true } },
} as const satisfies Prisma.GoogleCalendarEventInclude;

type GoogleEventDetails = Prisma.GoogleCalendarEventGetPayload<{ include: typeof GOOGLE_EVENT }>;
export type GoogleEventRow = Omit<GoogleEventDetails, 'description'>;

interface Period {
  from: Date;
  to: Date;
}

const ORDER = [{ startsAt: 'asc' }, { id: 'asc' }] as const;

function toData({ links: _links, ...input }: SaveCalendarEntryInput) {
  return {
    ...input,
    startsAt: toDate(input.startsAt),
    endsAt: toDate(input.endsAt),
    ...announcementPlan(input.notifyScheduledAt),
  };
}

const toLinks = (links: SaveCalendarEntryInput['links']) => ({
  create: links.map(({ type, id }, sortOrder) => ({ sortOrder, [LINK_COLUMN[type]]: id })),
});

/** Everything that touches the period, also what started before it. */
const during = ({ from, to }: Period) => ({
  startsAt: { lt: to },
  OR: [{ startsAt: { gte: from } }, { endsAt: { gte: from } }],
});

export class CalendarRepository {
  constructor(private readonly prisma: PrismaClient) {}

  listEntries(period: Period): Promise<CalendarEntryRow[]> {
    return this.prisma.calendarEntry.findMany({
      where: during(period),
      orderBy: [...ORDER],
      include: ENTRY,
    });
  }

  listGoogleEvents(period: Period): Promise<GoogleEventRow[]> {
    return this.prisma.googleCalendarEvent.findMany({
      where: during(period),
      orderBy: [...ORDER],
      include: GOOGLE_EVENT,
      // A list does not show it, and it can be long
      omit: { description: true },
    });
  }

  findGoogleEvent(id: string): Promise<GoogleEventDetails | null> {
    return this.prisma.googleCalendarEvent.findUnique({ where: { id }, include: GOOGLE_EVENT });
  }

  listLinkedTo(type: CalendarLinkType, id: string): Promise<CalendarEntryRow[]> {
    return this.prisma.calendarEntry.findMany({
      where: { links: { some: { [LINK_COLUMN[type]]: id } } },
      orderBy: [...ORDER],
      include: ENTRY,
    });
  }

  findEntry(id: string): Promise<CalendarEntryRow | null> {
    return this.prisma.calendarEntry.findUnique({ where: { id }, include: ENTRY });
  }

  createEntry(input: SaveCalendarEntryInput): Promise<CalendarEntryRow> {
    return this.prisma.calendarEntry.create({
      data: { ...toData(input), links: toLinks(input.links) },
      include: ENTRY,
    });
  }

  updateEntry(id: string, input: SaveCalendarEntryInput): Promise<CalendarEntryRow> {
    return this.prisma.calendarEntry.update({
      where: { id },
      data: { ...toData(input), links: { deleteMany: {}, ...toLinks(input.links) } },
      include: ENTRY,
    });
  }

  async deleteEntry(id: string): Promise<void> {
    await this.prisma.calendarEntry.delete({ where: { id } });
  }

  async countExisting(type: CalendarLinkType, ids: string[]): Promise<number> {
    const where = { id: { in: ids } };
    switch (type) {
      case 'OPPORTUNITY':
        return this.prisma.opportunity.count({ where });
      case 'TOPIC':
        return this.prisma.topic.count({ where });
      case 'PROPOSAL':
        return this.prisma.proposal.count({ where });
      case 'VOTE':
        return this.prisma.votingSession.count({ where });
      case 'COMMUNICATION':
        return this.prisma.communication.count({ where });
    }
  }

  /** Marks what is due as sent and returns it, so that two workers never send the same twice. */
  claimDueReminders(now: Date) {
    return this.prisma.calendarEntry.updateManyAndReturn({
      where: isAnnouncementDue(now),
      data: { notifiedAt: now },
    });
  }

  findSettings() {
    return this.prisma.appConfiguration.findUniqueOrThrow({
      where: { id: 1 },
      select: {
        timezone: true,
        gaRules: true,
        hideOpportunities: true,
        hideQATopics: true,
        hideProposals: true,
        hideVoting: true,
      },
    });
  }

  // --- What the app already knows ----------------------------------------------------------------

  listAssemblies() {
    return this.prisma.gaEvent.findMany({
      where: { startsOn: { not: null }, archivedAt: null },
      select: { id: true, name: true, startsOn: true },
    });
  }

  /** Opportunities that open or close. */
  listPlannedOpportunities({ from, to }: Period, now: Date) {
    const inPeriod = { gte: from, lt: to };
    return this.prisma.opportunity.findMany({
      where: {
        archivedAt: null,
        publishedSince: { lte: now },
        OR: [{ willOpenAt: inPeriod }, { willCloseAt: inPeriod }],
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, willOpenAt: true, willCloseAt: true, closedAt: true },
    });
  }

  /** Votes that open by themselves. */
  listPlannedVotes({ from, to }: Period, now: Date) {
    return this.prisma.votingSession.findMany({
      where: {
        archivedAt: null,
        publishedSince: { lte: now },
        willStartAt: { gte: from, lt: to },
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        willStartAt: true,
        event: { select: { id: true, name: true } },
      },
    });
  }

  /** Topics that open or close, and live sessions that start. */
  listPlannedTopics({ from, to }: Period, now: Date) {
    const inPeriod = { gte: from, lt: to };
    return this.prisma.topic.findMany({
      where: {
        archivedAt: null,
        publishedSince: { lte: now },
        OR: [
          { type: { not: 'LIVE' }, willOpenAt: inPeriod },
          { type: { not: 'LIVE' }, willCloseAt: inPeriod },
          { type: 'LIVE', shouldBeLiveAt: inPeriod },
        ],
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        type: true,
        willOpenAt: true,
        willCloseAt: true,
        closedAt: true,
        shouldBeLiveAt: true,
        event: { select: { id: true, name: true } },
      },
    });
  }
}
