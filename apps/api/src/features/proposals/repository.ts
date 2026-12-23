import { ensureAppConfiguration } from '../../core/db/app-configuration.js';
import { USER_SUMMARY_SELECT } from '../../core/db/users.js';
import type {
  AppConfiguration,
  GaEvent,
  Prisma,
  PrismaClient,
  ProposalStatus,
} from '../../generated/prisma/client.js';

const SUMMARY_INCLUDE = {
  parent: { select: { number: true } },
} satisfies Prisma.ProposalInclude;

const DETAIL_INCLUDE = {
  event: true,
  parent: { include: SUMMARY_INCLUDE },
  amendments: { include: SUMMARY_INCLUDE, orderBy: [{ number: 'asc' }, { submittedAt: 'asc' }] },
  submittedBy: { select: USER_SUMMARY_SELECT },
  votingSession: { select: { id: true, name: true, publishedSince: true } },
} satisfies Prisma.ProposalInclude;

export type ProposalSummaryRow = Prisma.ProposalGetPayload<{ include: typeof SUMMARY_INCLUDE }>;
export type ProposalRow = Prisma.ProposalGetPayload<{ include: typeof DETAIL_INCLUDE }>;

/** The row that was read. A change is only made while it is still the same. */
export type ProposalVersion = Pick<ProposalRow, 'id' | 'updatedAt'>;

export class ProposalsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  getConfiguration(): Promise<AppConfiguration> {
    return ensureAppConfiguration(this.prisma);
  }

  findEvent(id: string): Promise<GaEvent | null> {
    return this.prisma.gaEvent.findUnique({ where: { id } });
  }

  /** The next assembly, or else the last one, or else the newest event. */
  async findDefaultEvent(today: Date): Promise<GaEvent | null> {
    const next = await this.prisma.gaEvent.findFirst({
      where: { archivedAt: null, startsOn: { gte: today } },
      orderBy: { startsOn: 'asc' },
    });
    if (next) return next;
    return this.prisma.gaEvent.findFirst({
      where: { archivedAt: null },
      orderBy: [{ startsOn: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    });
  }

  /** `visibleTo` leaves out what others have not published yet. */
  list(eventId: string, visibleTo: string | null): Promise<ProposalSummaryRow[]> {
    return this.prisma.proposal.findMany({
      where: {
        eventId,
        ...(visibleTo && { OR: [{ status: 'PUBLISHED' }, { submittedById: visibleTo }] }),
      },
      include: SUMMARY_INCLUDE,
      orderBy: [{ number: { sort: 'asc', nulls: 'last' } }, { submittedAt: 'asc' }],
    });
  }

  find(id: string): Promise<ProposalRow | null> {
    return this.prisma.proposal.findUnique({ where: { id }, include: DETAIL_INCLUDE });
  }

  async create(data: Prisma.ProposalUncheckedCreateInput): Promise<string> {
    return (await this.prisma.proposal.create({ data })).id;
  }

  /** False when somebody else changed it in the meantime. */
  async update(
    { id, updatedAt }: ProposalVersion,
    data: Prisma.ProposalUncheckedUpdateManyInput,
  ): Promise<boolean> {
    const { count } = await this.prisma.proposal.updateMany({ where: { id, updatedAt }, data });
    return count > 0;
  }

  /** Gives it the next number of its event or, for an amendment, of its proposal. */
  publish(proposal: ProposalRow, reviewNote: string | null, now: Date): Promise<boolean> {
    const { id, updatedAt, eventId, parentId } = proposal;
    return this.prisma.$transaction(async (tx) => {
      // One at a time per event, so that no number is given twice.
      await tx.$queryRaw`SELECT id FROM ga_events WHERE id = ${eventId} FOR UPDATE`;
      const last = await tx.proposal.aggregate({
        where: { eventId, parentId },
        _max: { number: true },
      });
      const { count } = await tx.proposal.updateMany({
        where: { id, updatedAt },
        data: {
          status: 'PUBLISHED',
          number: (last._max.number ?? 0) + 1,
          publishedAt: now,
          reviewNote,
        },
      });
      return count > 0;
    });
  }

  /** Only what was never published; the others keep their number and stay on record. */
  async deleteUnpublished({ id, updatedAt }: ProposalVersion): Promise<boolean> {
    const status: { not: ProposalStatus } = { not: 'PUBLISHED' };
    const { count } = await this.prisma.proposal.deleteMany({
      where: { id, updatedAt, status, number: null },
    });
    return count > 0;
  }

  async votingSessionExists(id: string): Promise<boolean> {
    return (await this.prisma.votingSession.count({ where: { id } })) > 0;
  }

  findAddress(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        firstName: true,
        preferredLocale: true,
        emailNotificationsEnabled: true,
      },
    });
  }
}
