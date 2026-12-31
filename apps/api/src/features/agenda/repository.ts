import type {
  AddAgendaItemInput,
  AgendaChangeItem,
  AgendaStage,
  PublishedAgendaItem,
  SaveAgendaItemInput,
} from '@ga-app/shared';
import { findCurrentEvent } from '../../core/current-event.js';
import { iso } from '../../core/dates.js';
import { USER_SUMMARY_SELECT } from '../../core/db/users.js';
import type { Agenda, GaEvent, Prisma, PrismaClient } from '../../generated/prisma/client.js';

const ITEM_INCLUDE = {
  proposal: { select: { id: true, title: true, status: true } },
  topic: { select: { id: true, name: true, publishedSince: true } },
  votingSession: { select: { id: true, name: true, publishedSince: true } },
} satisfies Prisma.AgendaItemInclude;

const CHANGE_ITEM_SELECT = {
  id: true,
  title: true,
  startsAt: true,
  minutes: true,
} satisfies Prisma.AgendaItemSelect;

export type AgendaItemRow = Prisma.AgendaItemGetPayload<{ include: typeof ITEM_INCLUDE }>;
export type Tx = Prisma.TransactionClient;
/** An item of a restored or imported agenda. What is undefined stays as it is on an existing item. */
export interface AgendaItemDraft {
  id: string | undefined;
  title: string;
  description: string;
  startsAt: string | null;
  minutes: number | null;
  context?: string | undefined;
  proposalId?: string | null | undefined;
  topicId?: string | null | undefined;
  votingSessionId?: string | null | undefined;
}

/** Edits of the same person that follow each other within this time are one version. */
const SAME_EDIT_MS = 10 * 60_000;
/** More than this nobody scrolls through. */
const MAX_LISTED_EDITS = 50;

const sentOut = (eventId: string) =>
  ({ eventId, kind: { in: ['PROVISIONAL', 'FINAL'] } }) satisfies Prisma.AgendaVersionWhereInput;

const adoptedChanges = (eventId: string) =>
  ({ eventId, kind: 'BEFORE_CHANGE' }) satisfies Prisma.AgendaVersionWhereInput;

export class AgendaRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findEvent(id: string): Promise<GaEvent | null> {
    return this.prisma.gaEvent.findUnique({ where: { id } });
  }

  findCurrentEvent(): Promise<GaEvent | null> {
    return findCurrentEvent(this.prisma);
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

  findItem(id: string): Promise<AgendaItemRow | null> {
    return this.prisma.agendaItem.findUnique({ where: { id }, include: ITEM_INCLUDE });
  }

  /** One change at a time per agenda, so that two chairs or two taps cannot get in each other's way. */
  withLockedAgenda<T>(eventId: string, fn: (tx: Tx, agenda: Agenda) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          INSERT INTO agendas (event_id, updated_at) VALUES (${eventId}, now())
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

  /** Whether something of it is on record: a copy or an item that was discussed. */
  async wasUsed(tx: Tx, eventId: string): Promise<boolean> {
    const counts = await Promise.all([
      tx.agendaVersion.count({ where: { eventId, kind: { not: 'EDITED' } } }),
      tx.agendaItem.count({ where: { eventId, ...wasDiscussed } }),
    ]);
    return counts.some((count) => count > 0);
  }

  async deleteAgenda(tx: Tx, eventId: string): Promise<void> {
    await tx.agendaVersion.deleteMany({ where: { eventId, kind: 'EDITED' } });
    await tx.agendaItem.deleteMany({ where: { eventId } });
    await tx.agenda.delete({ where: { eventId } });
  }

  async findItemEvent(itemId: string): Promise<string | null> {
    const item = await this.prisma.agendaItem.findUnique({ where: { id: itemId } });
    return item?.eventId ?? null;
  }

  async linksExist(input: Partial<SaveAgendaItemInput>): Promise<boolean> {
    const [proposals, topics, sessions] = await Promise.all([
      input.proposalId ? this.prisma.proposal.count({ where: { id: input.proposalId } }) : 1,
      input.topicId ? this.prisma.topic.count({ where: { id: input.topicId } }) : 1,
      input.votingSessionId
        ? this.prisma.votingSession.count({ where: { id: input.votingSessionId } })
        : 1,
    ]);
    return proposals > 0 && topics > 0 && sessions > 0;
  }

  async addItem(tx: Tx, eventId: string, input: AddAgendaItemInput): Promise<void> {
    const { afterItemId, ...item } = input;
    const others = await this.listPlaces(tx, eventId);
    const data = toItemData(item);
    const { id } = await tx.agendaItem.create({
      data: { ...data, eventId, sortOrder: (others.at(-1)?.sortOrder ?? 0) + 1 },
    });
    const place = data.startsAt
      ? placeByTime(others, data.startsAt)
      : others.findIndex((other) => other.id === afterItemId) + 1 || others.length;
    if (place < others.length) await this.orderItems(tx, idsWith(others, id, place));
  }

  async findItemToEdit(tx: Tx, itemId: string): Promise<SaveAgendaItemInput | null> {
    const item = await tx.agendaItem.findUnique({
      where: { id: itemId },
      select: {
        title: true,
        description: true,
        startsAt: true,
        minutes: true,
        proposalId: true,
        topicId: true,
        votingSessionId: true,
      },
    });
    return item && { ...item, startsAt: item.startsAt?.toISOString() ?? null };
  }

  /** An item with another time only changes place when the times would no longer be in order. */
  async updateItem(tx: Tx, itemId: string, input: SaveAgendaItemInput): Promise<void> {
    const { startsAt } = toItemData(input);
    const { eventId, startsAt: previous } = await tx.agendaItem.findUniqueOrThrow({
      where: { id: itemId },
    });
    await tx.agendaItem.update({ where: { id: itemId }, data: toItemData(input) });
    if (!startsAt || startsAt.getTime() === previous?.getTime()) return;

    const all = await this.listPlaces(tx, eventId);
    const index = all.findIndex((item) => item.id === itemId);
    const others = all.toSpliced(index, 1);
    const isInOrder = others.every(
      (other, place) =>
        !other.startsAt ||
        (place < index ? other.startsAt <= startsAt : other.startsAt >= startsAt),
    );
    if (isInOrder) return;
    await this.orderItems(tx, idsWith(others, itemId, placeByTime(others, startsAt)));
  }

  private listPlaces(tx: Tx, eventId: string) {
    return tx.agendaItem.findMany({
      where: { eventId },
      select: { id: true, startsAt: true, sortOrder: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
  }

  /** Changes nothing and returns false when the text is not what the writer started from. */
  async updateContext(tx: Tx, itemId: string, context: string, previous: string) {
    const where = { id: itemId, context: previous };
    return (await tx.agendaItem.updateMany({ where, data: { context } })).count > 0;
  }

  deleteItem(tx: Tx, itemId: string): Promise<unknown> {
    return tx.agendaItem.deleteMany({ where: { id: itemId } });
  }

  async itemIds(tx: Tx, eventId: string): Promise<string[]> {
    return (await this.listPlaces(tx, eventId)).map(({ id }) => id);
  }

  async orderItems(tx: Tx, itemIds: readonly string[]): Promise<void> {
    for (const [index, id] of itemIds.entries()) {
      await tx.agendaItem.update({ where: { id }, data: { sortOrder: index + 1 } });
    }
  }

  /** Its times go as well: an item that is not done yet did not start either. */
  reopenItem(tx: Tx, itemId: string): Promise<unknown> {
    return tx.agendaItem.update({
      where: { id: itemId },
      data: { startedAt: null, doneAt: null },
    });
  }

  findDiscussedOutside(tx: Tx, eventId: string, itemIds: readonly string[]) {
    return tx.agendaItem.findFirst({
      where: { eventId, id: { notIn: [...itemIds] }, ...wasDiscussed },
      select: { title: true },
    });
  }

  /** Makes the agenda exactly this list: other items go, and an item without a known id is new. */
  async replaceItems(tx: Tx, eventId: string, items: readonly AgendaItemDraft[]): Promise<void> {
    const existing = new Set(await this.itemIds(tx, eventId));
    const kept = items.flatMap(({ id }) => (id ? [id] : []));
    await tx.agendaItem.deleteMany({ where: { eventId, id: { notIn: kept } } });
    const links = await this.existingLinks(tx, items);
    for (const [index, { id, ...item }] of items.entries()) {
      const data = {
        ...item,
        proposalId: links.known(item.proposalId),
        topicId: links.known(item.topicId),
        votingSessionId: links.known(item.votingSessionId),
        startsAt: item.startsAt ? new Date(item.startsAt) : null,
        sortOrder: index + 1,
      };
      if (id && existing.has(id)) await tx.agendaItem.update({ where: { id }, data });
      else await tx.agendaItem.create({ data: { ...data, eventId, ...(id && { id }) } });
    }
  }

  /** What an old version points to can be deleted by now. */
  private async existingLinks(tx: Tx, items: readonly AgendaItemDraft[]) {
    const idsOf = (key: 'proposalId' | 'topicId' | 'votingSessionId') => ({
      where: { id: { in: items.flatMap((item) => item[key] ?? []) } },
      select: { id: true },
    });
    const rows = await Promise.all([
      tx.proposal.findMany(idsOf('proposalId')),
      tx.topic.findMany(idsOf('topicId')),
      tx.votingSession.findMany(idsOf('votingSessionId')),
    ]);
    const ids = new Set(rows.flat().map(({ id }) => id));
    return {
      known: (id: string | null | undefined) => (id && !ids.has(id) ? null : id),
    };
  }

  startItem(tx: Tx, itemId: string, startedAt: Date): Promise<unknown> {
    return tx.agendaItem.update({ where: { id: itemId }, data: { startedAt, doneAt: null } });
  }

  finishItem(tx: Tx, itemId: string, doneAt: Date): Promise<unknown> {
    return tx.agendaItem.update({ where: { id: itemId }, data: { doneAt } });
  }

  storedRules() {
    return this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { gaRules: true, timezone: true },
    });
  }

  /** Keeps the agenda as it is now: the team changes it because the assembly adopted this. */
  async keepAgendaBefore(
    tx: Tx,
    amendment: { id: string; eventId: string; text: string },
    validFrom: Date,
  ): Promise<void> {
    const { id: amendmentId, eventId, text: reason } = amendment;
    if ((await tx.agendaVersion.count({ where: { amendmentId } })) > 0) return;
    const items = await this.listChangeItems(eventId, tx);
    const data = { eventId, kind: 'BEFORE_CHANGE', amendmentId, reason, validFrom, items } as const;
    await tx.agendaVersion.create({ data });
  }

  async dropAgendaChange(tx: Tx, amendmentId: string): Promise<void> {
    await tx.agendaVersion.deleteMany({ where: { amendmentId } });
  }

  async wasChanged(eventId: string): Promise<boolean> {
    return (await this.prisma.agendaVersion.count({ where: adoptedChanges(eventId) })) > 0;
  }

  /** What the assembly adopted, the last one first. */
  listChanges(eventId: string) {
    return this.prisma.agendaVersion.findMany({
      where: adoptedChanges(eventId),
      orderBy: { validFrom: 'desc' },
    });
  }

  /** The agenda in the form in which a change keeps it. */
  async listChangeItems(eventId: string, tx: Tx = this.prisma): Promise<AgendaChangeItem[]> {
    const items = await tx.agendaItem.findMany({
      where: { eventId },
      select: CHANGE_ITEM_SELECT,
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    return items.map((item) => ({ ...item, startsAt: iso(item.startsAt) }));
  }

  // --- Sending out the agenda ------------------------------------------------------------------

  async findLastPublication(eventId: string, tx: Tx = this.prisma) {
    const [last] = await this.listPublications(eventId, tx, 1);
    return last ?? null;
  }

  /** What the team sent out, the last one first. */
  async listPublications(eventId: string, tx: Tx = this.prisma, take?: number) {
    const rows = await tx.agendaVersion.findMany({
      where: sentOut(eventId),
      orderBy: { validFrom: 'desc' },
      ...(take && { take }),
    });
    return rows.flatMap(({ id, kind, validFrom, items }) =>
      kind !== 'PROVISIONAL' && kind !== 'FINAL'
        ? []
        : [{ id, stage: kind, publishedAt: validFrom, items }],
    );
  }

  addPublication(
    tx: Tx,
    eventId: string,
    stage: AgendaStage,
    items: PublishedAgendaItem[],
  ): Promise<unknown> {
    return tx.agendaVersion.create({
      data: { eventId, kind: stage, items, validFrom: new Date() },
    });
  }

  /** The agenda in the form in which a publication keeps it. */
  async listPublishedItems(eventId: string, tx: Tx = this.prisma): Promise<PublishedAgendaItem[]> {
    const items = await tx.agendaItem.findMany({
      where: { eventId },
      select: {
        ...CHANGE_ITEM_SELECT,
        description: true,
        context: true,
        proposalId: true,
        topicId: true,
        votingSessionId: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    return items.map((item) => ({ ...item, startsAt: iso(item.startsAt) }));
  }

  // --- What the team edited ---------------------------------------------------------------------

  /**
   * Keeps the agenda after an edit. The first time it also keeps the one from before, unless that is
   * what was sent out last.
   */
  async keepEdit(
    tx: Tx,
    eventId: string,
    editorId: string,
    before: PublishedAgendaItem[],
    isOwnVersion: boolean,
  ): Promise<void> {
    const items = await this.listPublishedItems(eventId, tx);
    if (JSON.stringify(items) === JSON.stringify(before)) return;
    const now = new Date();
    const last = await tx.agendaVersion.findFirst({
      where: { eventId },
      orderBy: { validFrom: 'desc' },
    });
    const isSameEdit =
      !isOwnVersion &&
      last?.kind === 'EDITED' &&
      last.editorId === editorId &&
      now.getTime() - last.validFrom.getTime() < SAME_EDIT_MS;
    if (isSameEdit) {
      await tx.agendaVersion.update({ where: { id: last.id }, data: { items, validFrom: now } });
      return;
    }
    const isFirst = (await tx.agendaVersion.count({ where: { eventId, kind: 'EDITED' } })) === 0;
    const wasSent = last && last.kind !== 'BEFORE_CHANGE';
    if (isFirst && !wasSent && before.length > 0) {
      const validFrom = new Date(now.getTime() - 1);
      await tx.agendaVersion.create({
        data: { eventId, kind: 'EDITED', items: before, validFrom },
      });
    }
    await tx.agendaVersion.create({
      data: { eventId, kind: 'EDITED', items, editorId, validFrom: now },
    });
  }

  listEdits(eventId: string) {
    return this.prisma.agendaVersion.findMany({
      where: { eventId, kind: 'EDITED' },
      include: { editor: { select: USER_SUMMARY_SELECT } },
      orderBy: { validFrom: 'desc' },
      take: MAX_LISTED_EDITS,
    });
  }

  /** One with the whole agenda in it, so not the copy from before a change by the assembly. */
  findWholeVersion(tx: Tx, eventId: string, id: string) {
    return tx.agendaVersion.findFirst({
      where: { eventId, id, kind: { not: 'BEFORE_CHANGE' } },
    });
  }

  // --- Procedural questions on the agenda ------------------------------------------------------

  /** Whether the assembly dealt with any item yet. Also true during a break. */
  async hasStarted(eventId: string, tx: Tx = this.prisma): Promise<boolean> {
    const item = await tx.agendaItem.findFirst({
      where: { eventId, startedAt: { not: null } },
      select: { id: true },
    });
    return item !== null;
  }

  listAmendments(eventId: string) {
    return this.prisma.agendaAmendment.findMany({
      where: { eventId },
      include: { user: { select: USER_SUMMARY_SELECT } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  /** Those that people asked in the topics of this event, as far as everybody can see the topic. */
  listProceduralPosts(eventId: string) {
    return this.prisma.post.findMany({
      where: { isProcedural: true, topic: { eventId, publishedSince: { lte: new Date() } } },
      include: {
        author: { select: USER_SUMMARY_SELECT },
        topic: { select: { id: true, name: true } },
        _count: { select: { answers: true } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  /** Topics of the items on the agenda that still take procedural questions. */
  async listOpenTopicIds(eventId: string): Promise<string[]> {
    const topics = await this.prisma.topic.findMany({
      where: {
        eventId,
        agendaItems: { some: { eventId } },
        publishedSince: { lte: new Date() },
        archivedAt: null,
      },
      select: { id: true },
    });
    return topics.map(({ id }) => id);
  }

  listWaitingAmendments(tx: Tx, eventId: string, userId: string) {
    return tx.agendaAmendment.findMany({
      where: { eventId, userId, status: 'SUBMITTED' },
      select: { itemId: true, text: true },
    });
  }

  findAmendment(tx: Tx, eventId: string, id: string) {
    return tx.agendaAmendment.findFirst({ where: { eventId, id } });
  }

  addAmendment(tx: Tx, data: Prisma.AgendaAmendmentUncheckedCreateInput): Promise<{ id: string }> {
    return tx.agendaAmendment.create({ data, select: { id: true } });
  }

  updateAmendment(
    tx: Tx,
    id: string,
    data: Prisma.AgendaAmendmentUncheckedUpdateInput,
  ): Promise<unknown> {
    return tx.agendaAmendment.update({ where: { id }, data });
  }

  /** Everybody with an account: the app does not know yet who will take part. */
  async listMemberIds(): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: { bannedAt: null, lastLoginAt: { not: null } },
      select: { id: true },
    });
    return users.map((user) => user.id);
  }

  listEventsWithAgendaAfter(day: string): Promise<GaEvent[]> {
    return this.prisma.gaEvent.findMany({
      where: { archivedAt: null, startsOn: { gt: new Date(day) }, agenda: { isNot: null } },
    });
  }
}

const wasDiscussed = {
  OR: [{ startedAt: { not: null } }, { doneAt: { not: null } }],
} satisfies Prisma.AgendaItemWhereInput;

/** Before the first item that starts later, else at the end. */
function placeByTime(items: readonly { startsAt: Date | null }[], startsAt: Date): number {
  const place = items.findIndex((item) => item.startsAt && item.startsAt > startsAt);
  return place === -1 ? items.length : place;
}

/** The ids in their order, with one more at the given place. */
const idsWith = (items: readonly { id: string }[], id: string, place: number) =>
  items.map((item) => item.id).toSpliced(place, 0, id);

function toItemData(input: SaveAgendaItemInput) {
  return { ...input, startsAt: input.startsAt ? new Date(input.startsAt) : null };
}
