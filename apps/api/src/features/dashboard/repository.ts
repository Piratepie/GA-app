import type {
  SaveCommunicationInput,
  SaveDeadlineInput,
  SaveUsefulLinkInput,
} from '@ga-app/shared';
import { toDate } from '../../core/dates.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';

const EVENT = { event: { select: { name: true } } } as const;

export type CommunicationRow = Prisma.CommunicationGetPayload<{ include: typeof EVENT }>;
export type DeadlineRow = Prisma.DeadlineGetPayload<{ include: typeof EVENT }>;
export type UsefulLinkRow = Prisma.UsefulLinkGetPayload<{ include: typeof EVENT }>;

const LINK_ORDER = [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as const;

const inYear = (year: number) => ({
  gte: new Date(Date.UTC(year, 0, 1)),
  lt: new Date(Date.UTC(year + 1, 0, 1)),
});

/** A new moment in the future means that people should be told (again). */
const notification = (notifyScheduledAt: string | null | undefined, now: Date) => {
  const at = toDate(notifyScheduledAt);
  return { notifyScheduledAt: at, ...(at && at > now ? { notifiedAt: null } : {}) };
};

const isDue = (now: Date) => ({ notifiedAt: null, notifyScheduledAt: { lte: now } });

export class DashboardRepository {
  constructor(private readonly prisma: PrismaClient) {}

  // --- Communications --------------------------------------------------------------------------

  listCommunications(year?: number): Promise<CommunicationRow[]> {
    return this.prisma.communication.findMany({
      where: year ? { date: inYear(year) } : { archivedAt: null },
      orderBy: [{ date: 'desc' }, { id: 'asc' }],
      include: EVENT,
    });
  }

  async communicationYears(): Promise<number[]> {
    const rows = await this.prisma.$queryRaw<Array<{ year: number }>>`
      SELECT DISTINCT extract(year FROM date AT TIME ZONE 'UTC')::int AS year
      FROM communications ORDER BY year DESC`;
    return rows.map(({ year }) => year);
  }

  findCommunication(id: string): Promise<CommunicationRow | null> {
    return this.prisma.communication.findUnique({ where: { id }, include: EVENT });
  }

  createCommunication(input: SaveCommunicationInput, now: Date): Promise<CommunicationRow> {
    return this.prisma.communication.create({
      data: {
        ...input,
        date: toDate(input.date),
        ...notification(input.notifyScheduledAt, now),
      },
      include: EVENT,
    });
  }

  updateCommunication(
    id: string,
    input: SaveCommunicationInput,
    now: Date,
  ): Promise<CommunicationRow> {
    return this.prisma.communication.update({
      where: { id },
      data: {
        ...input,
        date: toDate(input.date),
        ...notification(input.notifyScheduledAt, now),
      },
      include: EVENT,
    });
  }

  setCommunicationArchived(id: string, archivedAt: Date | null): Promise<CommunicationRow> {
    return this.prisma.communication.update({
      where: { id },
      data: { archivedAt },
      include: EVENT,
    });
  }

  async deleteCommunication(id: string): Promise<void> {
    await this.prisma.communication.delete({ where: { id } });
  }

  isImage(id: string): Promise<boolean> {
    return this.prisma.mediaFile
      .count({ where: { id, kind: 'IMAGE' } })
      .then((count) => count === 1);
  }

  // --- Deadlines -------------------------------------------------------------------------------

  listDeadlines(now: Date, year?: number): Promise<DeadlineRow[]> {
    return this.prisma.deadline.findMany({
      where: { at: year ? inYear(year) : { gte: now } },
      orderBy: [{ at: 'asc' }, { id: 'asc' }],
      include: EVENT,
    });
  }

  async deadlineYears(): Promise<number[]> {
    const rows = await this.prisma.$queryRaw<Array<{ year: number }>>`
      SELECT DISTINCT extract(year FROM at AT TIME ZONE 'UTC')::int AS year
      FROM deadlines ORDER BY year DESC`;
    return rows.map(({ year }) => year);
  }

  createDeadline(input: SaveDeadlineInput, now: Date): Promise<DeadlineRow> {
    return this.prisma.deadline.create({
      data: { ...input, at: toDate(input.at), ...notification(input.notifyScheduledAt, now) },
      include: EVENT,
    });
  }

  updateDeadline(id: string, input: SaveDeadlineInput, now: Date): Promise<DeadlineRow> {
    return this.prisma.deadline.update({
      where: { id },
      data: { ...input, at: toDate(input.at), ...notification(input.notifyScheduledAt, now) },
      include: EVENT,
    });
  }

  async deleteDeadline(id: string): Promise<void> {
    await this.prisma.deadline.delete({ where: { id } });
  }

  // --- Useful links ----------------------------------------------------------------------------

  listLinks(): Promise<UsefulLinkRow[]> {
    return this.prisma.usefulLink.findMany({ orderBy: [...LINK_ORDER], include: EVENT });
  }

  async createLink(input: SaveUsefulLinkInput): Promise<UsefulLinkRow> {
    const last = await this.prisma.usefulLink.aggregate({ _max: { sortOrder: true } });
    return this.prisma.usefulLink.create({
      data: { ...input, sortOrder: (last._max.sortOrder ?? 0) + 1 },
      include: EVENT,
    });
  }

  updateLink(id: string, input: SaveUsefulLinkInput): Promise<UsefulLinkRow> {
    return this.prisma.usefulLink.update({ where: { id }, data: input, include: EVENT });
  }

  async deleteLink(id: string): Promise<void> {
    await this.prisma.usefulLink.delete({ where: { id } });
  }

  /** Returns false when one of the two links does not exist (any more). */
  async swapLinks(id: string, otherId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Two managers reordering at once would otherwise overwrite each other
      await tx.$queryRaw`SELECT id FROM useful_links ORDER BY id FOR UPDATE`;
      const links = await tx.usefulLink.findMany({ orderBy: [...LINK_ORDER] });
      const from = links.findIndex((link) => link.id === id);
      const to = links.findIndex((link) => link.id === otherId);
      const [a, b] = [links[from], links[to]];
      if (!a || !b) return false;
      links[from] = b;
      links[to] = a;
      for (const [index, link] of links.entries()) {
        const sortOrder = index + 1;
        if (link.sortOrder !== sortOrder) {
          await tx.usefulLink.update({ where: { id: link.id }, data: { sortOrder } });
        }
      }
      return true;
    });
  }

  // --- Notifications ---------------------------------------------------------------------------

  /** Marks what is due as sent and returns it, so that two workers never send the same twice. */
  async claimDueCommunications(now: Date): Promise<CommunicationRow[]> {
    const claimed = await this.prisma.communication.updateManyAndReturn({
      where: { archivedAt: null, ...isDue(now) },
      data: { notifiedAt: now },
      include: EVENT,
    });
    return claimed;
  }

  async claimDueDeadlines(now: Date): Promise<DeadlineRow[]> {
    return this.prisma.deadline.updateManyAndReturn({
      where: isDue(now),
      data: { notifiedAt: now },
      include: EVENT,
    });
  }

  findRecipients() {
    return this.prisma.user.findMany({
      where: { emailNotificationsEnabled: true, isBanned: false, email: { not: '' } },
      select: { email: true, firstName: true, lastName: true, preferredLocale: true },
    });
  }
}
