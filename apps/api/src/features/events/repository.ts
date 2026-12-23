import type { GaEvent, PrismaClient } from '../../generated/prisma/client.js';

export class EventsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(includeArchived: boolean): Promise<GaEvent[]> {
    const rows = await this.prisma.gaEvent.findMany({
      where: includeArchived ? undefined : { archivedAt: null },
      orderBy: { name: 'asc' },
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  async findById(id: string): Promise<GaEvent | null> {
    return this.prisma.gaEvent.findUnique({ where: { id } });
  }

  async create(name: string): Promise<GaEvent> {
    return this.prisma.gaEvent.create({ data: { name } });
  }

  async update(id: string, name: string): Promise<GaEvent> {
    return this.prisma.gaEvent.update({ where: { id }, data: { name } });
  }

  async setArchivedAt(id: string, archivedAt: Date | null): Promise<GaEvent> {
    return this.prisma.gaEvent.update({ where: { id }, data: { archivedAt } });
  }

  async countReferences(
    id: string,
  ): Promise<Record<'topics' | 'votingSessions' | 'agendaItems', number>> {
    const [topics, votingSessions, agendaItems] = await Promise.all([
      this.prisma.topic.count({ where: { eventId: id } }),
      this.prisma.votingSession.count({ where: { eventId: id } }),
      this.prisma.agendaItem.count({ where: { eventId: id } }),
    ]);
    return { topics, votingSessions, agendaItems };
  }

  async delete(id: string): Promise<void> {
    await this.prisma.gaEvent.delete({ where: { id } });
  }
}
