import type { ActivityFilter } from '@ga-app/shared';
import type { ActivityLogEntry, Prisma, PrismaClient } from '../../generated/prisma/client.js';

const MAX_MATCHING_PEOPLE = 100;

/** These characters have a meaning of their own in a search by the database. */
const literal = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export class ActivityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async where(filter: ActivityFilter): Promise<Prisma.ActivityLogEntryWhereInput> {
    return {
      ...(filter.area ? { action: { startsWith: `${filter.area}.` } } : {}),
      ...(filter.who
        ? { actorKind: filter.who === 'ELEVATED' ? { in: ['ADMIN', 'ROLE'] } : filter.who }
        : {}),
      at: {
        ...(filter.from ? { gte: filter.from } : {}),
        ...(filter.until ? { lt: filter.until } : {}),
      },
      ...(filter.search ? { OR: await this.matches(filter.search) } : {}),
    };
  }

  /** By or about somebody with this name, or about something with this name. */
  private async matches(search: string): Promise<Prisma.ActivityLogEntryWhereInput[]> {
    const people = await this.prisma.user.findMany({
      where: {
        AND: search.split(/\s+/).map((word) => {
          const contains = { contains: word, mode: 'insensitive' as const };
          return { OR: [{ id: contains }, { firstName: contains }, { lastName: contains }] };
        }),
      },
      take: MAX_MATCHING_PEOPLE,
      select: { id: true },
    });
    // The details are stored as JSON, where for example a quotation mark is written as \".
    const inJson = (text: string) => literal(JSON.stringify(text).slice(1, -1));
    return [
      { actorId: { in: people.map((person) => person.id) } },
      { actorId: { contains: literal(search), mode: 'insensitive' } },
      { details: { contains: inJson(search), mode: 'insensitive' } },
      ...people.map((person) => ({ details: { contains: literal(JSON.stringify(person.id)) } })),
    ];
  }

  async list(
    where: Prisma.ActivityLogEntryWhereInput,
    page: { skip?: number; take: number },
  ): Promise<{ rows: ActivityLogEntry[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.activityLogEntry.findMany({ where, orderBy: { seq: 'desc' }, ...page }),
      this.prisma.activityLogEntry.count({ where }),
    ]);
    return { rows, total };
  }

  async namesOf(ids: readonly string[]) {
    return this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, firstName: true, lastName: true },
    });
  }

  findByHash(hash: string) {
    return this.prisma.activityLogEntry.findUnique({
      where: { hash },
      select: { seq: true, at: true },
    });
  }
}
