import { findCurrentEvent } from '../../core/current-event.js';
import type { GaEvent, PrismaClient } from '../../generated/prisma/client.js';

type EventData = Pick<GaEvent, 'name'> & { startsOn: Date | null | undefined };

export class EventsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(includeArchived: boolean): Promise<GaEvent[]> {
    const rows = await this.prisma.gaEvent.findMany({
      where: includeArchived ? undefined : { archivedAt: null },
      orderBy: { name: 'asc' },
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  findCurrent(): Promise<GaEvent | null> {
    return findCurrentEvent(this.prisma);
  }

  async findById(id: string): Promise<GaEvent | null> {
    return this.prisma.gaEvent.findUnique({ where: { id } });
  }

  async create(data: EventData): Promise<GaEvent> {
    return this.prisma.gaEvent.create({ data });
  }

  async update(id: string, data: EventData): Promise<GaEvent> {
    return this.prisma.gaEvent.update({ where: { id }, data });
  }

  async setArchivedAt(id: string, archivedAt: Date | null): Promise<GaEvent> {
    return this.prisma.gaEvent.update({ where: { id }, data: { archivedAt } });
  }

  async countReferences(
    id: string,
  ): Promise<
    Record<
      | 'topics'
      | 'votingSessions'
      | 'agendaItems'
      | 'agendaPublications'
      | 'proposals'
      | 'delegations'
      | 'votingWeights',
      number
    >
  > {
    const [
      topics,
      votingSessions,
      agendaItems,
      agendaPublications,
      proposals,
      delegations,
      votingWeights,
    ] = await Promise.all([
      this.prisma.topic.count({ where: { eventId: id } }),
      this.prisma.votingSession.count({ where: { eventId: id } }),
      this.prisma.agendaItem.count({ where: { eventId: id } }),
      this.prisma.agendaVersion.count({
        where: { eventId: id, kind: { in: ['PROVISIONAL', 'FINAL'] } },
      }),
      this.prisma.proposal.count({ where: { eventId: id } }),
      this.prisma.delegation.count({ where: { eventId: id } }),
      this.prisma.publishedVotingWeights.count({ where: { eventId: id } }),
    ]);
    return {
      topics,
      votingSessions,
      agendaItems,
      agendaPublications,
      proposals,
      delegations,
      votingWeights,
    };
  }

  async delete(id: string): Promise<void> {
    await this.prisma.gaEvent.delete({ where: { id } });
  }
}
