import type { SaveAgendaItemInput } from '@ga-app/shared';
import { USER_SUMMARY_SELECT } from '../../core/db/users.js';
import type { Agenda, GaEvent, Prisma, PrismaClient } from '../../generated/prisma/client.js';

const ITEM_INCLUDE = {
  proposal: { select: { id: true, title: true, status: true } },
  topic: { select: { id: true, name: true, publishedSince: true } },
  votingSession: { select: { id: true, name: true, publishedSince: true } },
} satisfies Prisma.AgendaItemInclude;

const SPEAKER_INCLUDE = {
  user: { select: USER_SUMMARY_SELECT },
} satisfies Prisma.SpeakerRequestInclude;

export type AgendaItemRow = Prisma.AgendaItemGetPayload<{ include: typeof ITEM_INCLUDE }>;
export type SpeakerRow = Prisma.SpeakerRequestGetPayload<{ include: typeof SPEAKER_INCLUDE }>;
export type Tx = Prisma.TransactionClient;

export class AgendaRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findEvent(id: string): Promise<GaEvent | null> {
    return this.prisma.gaEvent.findUnique({ where: { id } });
  }

  /** The event whose agenda was used last, or else the newest event. */
  async findDefaultEvent(includeUnpublished: boolean): Promise<GaEvent | null> {
    const agenda = await this.prisma.agenda.findFirst({
      where: {
        event: { archivedAt: null },
        ...(includeUnpublished ? {} : { isPublished: true }),
      },
      orderBy: { updatedAt: 'desc' },
      include: { event: true },
    });
    if (agenda) return agenda.event;
    return this.prisma.gaEvent.findFirst({
      where: { archivedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  findAgenda(eventId: string): Promise<Agenda | null> {
    return this.prisma.agenda.findUnique({ where: { eventId } });
  }

  listItems(eventId: string): Promise<AgendaItemRow[]> {
    return this.prisma.agendaItem.findMany({
      where: { eventId },
      include: ITEM_INCLUDE,
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
  }

  /** Everybody who waits or speaks, first come first served. */
  listSpeakers(itemId: string): Promise<SpeakerRow[]> {
    return this.prisma.speakerRequest.findMany({
      where: { itemId, finishedAt: null },
      include: SPEAKER_INCLUDE,
      orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
    });
  }

  /** One change at a time per agenda, so that two chairs or two taps cannot get in each other's way. */
  withLockedAgenda<T>(eventId: string, fn: (tx: Tx, agenda: Agenda) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          INSERT INTO agendas (event_id, speaking_seconds, updated_at)
          VALUES (
            ${eventId},
            (SELECT (ga_rules->>'speakingSeconds')::int FROM app_configurations WHERE id = 1),
            now()
          )
          ON CONFLICT (event_id) DO NOTHING`;
        await tx.$queryRaw`SELECT event_id FROM agendas WHERE event_id = ${eventId} FOR UPDATE`;
        return fn(tx, await tx.agenda.findUniqueOrThrow({ where: { eventId } }));
      },
      { maxWait: 15_000, timeout: 30_000 },
    );
  }

  updateAgenda(tx: Tx, eventId: string, data: Prisma.AgendaUncheckedUpdateInput): Promise<unknown> {
    return tx.agenda.update({ where: { eventId }, data });
  }

  async findItemEvent(itemId: string): Promise<string | null> {
    const item = await this.prisma.agendaItem.findUnique({ where: { id: itemId } });
    return item?.eventId ?? null;
  }

  async linksExist(input: SaveAgendaItemInput): Promise<boolean> {
    const [proposals, topics, sessions] = await Promise.all([
      input.proposalId ? this.prisma.proposal.count({ where: { id: input.proposalId } }) : 1,
      input.topicId ? this.prisma.topic.count({ where: { id: input.topicId } }) : 1,
      input.votingSessionId
        ? this.prisma.votingSession.count({ where: { id: input.votingSessionId } })
        : 1,
    ]);
    return proposals > 0 && topics > 0 && sessions > 0;
  }

  async addItem(tx: Tx, eventId: string, input: SaveAgendaItemInput): Promise<void> {
    const last = await tx.agendaItem.aggregate({ where: { eventId }, _max: { sortOrder: true } });
    await tx.agendaItem.create({
      data: { ...toItemData(input), eventId, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    });
  }

  updateItem(tx: Tx, itemId: string, input: SaveAgendaItemInput): Promise<unknown> {
    return tx.agendaItem.update({ where: { id: itemId }, data: toItemData(input) });
  }

  deleteItem(tx: Tx, itemId: string): Promise<unknown> {
    return tx.agendaItem.deleteMany({ where: { id: itemId } });
  }

  async itemIds(tx: Tx, eventId: string): Promise<string[]> {
    const rows = await tx.agendaItem.findMany({ where: { eventId }, select: { id: true } });
    return rows.map((row) => row.id);
  }

  async orderItems(tx: Tx, itemIds: readonly string[]): Promise<void> {
    for (const [index, id] of itemIds.entries()) {
      await tx.agendaItem.update({ where: { id }, data: { sortOrder: index + 1 } });
    }
  }

  setItemDone(tx: Tx, itemId: string, doneAt: Date | null): Promise<unknown> {
    return tx.agendaItem.update({ where: { id: itemId }, data: { doneAt } });
  }

  async isWaiting(tx: Tx, itemId: string, userId: string): Promise<boolean> {
    const where = { itemId, userId, calledAt: null, finishedAt: null };
    return (await tx.speakerRequest.count({ where })) > 0;
  }

  addSpeaker(tx: Tx, data: Prisma.SpeakerRequestUncheckedCreateInput): Promise<unknown> {
    return tx.speakerRequest.create({ data });
  }

  /** Somebody who is still waiting for the floor. */
  findWaiting(tx: Tx, itemId: string, requestId: string) {
    return tx.speakerRequest.findFirst({
      where: { id: requestId, itemId, calledAt: null, finishedAt: null },
    });
  }

  removeSpeaker(tx: Tx, requestId: string): Promise<unknown> {
    return tx.speakerRequest.delete({ where: { id: requestId } });
  }

  giveFloor(tx: Tx, requestId: string, now: Date): Promise<unknown> {
    return tx.speakerRequest.update({ where: { id: requestId }, data: { calledAt: now } });
  }

  finishSpeaking(tx: Tx, itemId: string, now: Date): Promise<unknown> {
    return tx.speakerRequest.updateMany({
      where: { itemId, calledAt: { not: null }, finishedAt: null },
      data: { finishedAt: now },
    });
  }
}

function toItemData(input: SaveAgendaItemInput) {
  return { ...input, startsAt: input.startsAt ? new Date(input.startsAt) : null };
}
