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
import { isConfirmedDelegate } from '../../core/delegations.js';
import type {
  Agenda,
  GaEvent,
  MotionStatus,
  Prisma,
  PrismaClient,
} from '../../generated/prisma/client.js';

const ITEM_INCLUDE = {
  proposal: { select: { id: true, title: true, status: true, outcome: true, submittedById: true } },
  topic: { select: { id: true, name: true, publishedSince: true } },
  votingSession: { select: { id: true, name: true, publishedSince: true } },
} satisfies Prisma.AgendaItemInclude;

const SPEAKER_INCLUDE = {
  user: { select: USER_SUMMARY_SELECT },
} satisfies Prisma.SpeakerRequestInclude;

const MOTION_INCLUDE = {
  user: { select: USER_SUMMARY_SELECT },
  votingSession: { select: { id: true, name: true, publishedSince: true } },
  objections: {
    include: { user: { select: USER_SUMMARY_SELECT } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.MotionInclude;

const CHANGE_ITEM_SELECT = {
  id: true,
  title: true,
  startsAt: true,
  minutes: true,
} satisfies Prisma.AgendaItemSelect;

export type AgendaItemRow = Prisma.AgendaItemGetPayload<{ include: typeof ITEM_INCLUDE }>;
export type SpeakerRow = Prisma.SpeakerRequestGetPayload<{ include: typeof SPEAKER_INCLUDE }>;
export type MotionRow = Prisma.MotionGetPayload<{ include: typeof MOTION_INCLUDE }>;
/** How a question left the list without getting the floor: one of the two is filled in. */
export type QuestionOutcome = Pick<SpeakerRow, 'coveredBy' | 'rejectionReason'>;
export type Tx = Prisma.TransactionClient;

const ACTIVE_MOTIONS: MotionStatus[] = ['WAITING', 'OPEN', 'VOTING'];
const DECIDED_MOTIONS: MotionStatus[] = ['ADOPTED', 'REJECTED'];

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

  /** Everybody who waits or speaks, and the questions that were settled without the floor, first come first served. */
  listSpeakers(itemId: string): Promise<SpeakerRow[]> {
    return this.prisma.speakerRequest.findMany({
      where: {
        itemId,
        OR: [
          { finishedAt: null },
          { coveredBy: { not: null } },
          { rejectionReason: { not: null } },
        ],
      },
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
    const rows = await tx.agendaItem.findMany({ where: { eventId }, select: { id: true } });
    return rows.map((row) => row.id);
  }

  async orderItems(tx: Tx, itemIds: readonly string[]): Promise<void> {
    for (const [index, id] of itemIds.entries()) {
      await tx.agendaItem.update({ where: { id }, data: { sortOrder: index + 1 } });
    }
  }

  startItem(tx: Tx, itemId: string, startedAt: Date): Promise<unknown> {
    return tx.agendaItem.update({ where: { id: itemId }, data: { startedAt, doneAt: null } });
  }

  finishItem(tx: Tx, itemId: string, doneAt: Date): Promise<unknown> {
    return tx.agendaItem.update({ where: { id: itemId }, data: { doneAt } });
  }

  /** What one person has on the list: what waits, and the covered questions that everybody sees. */
  listOwn(tx: Tx, itemId: string, userId: string) {
    return tx.speakerRequest.findMany({
      where: {
        itemId,
        userId,
        OR: [{ calledAt: null, finishedAt: null }, { coveredBy: { not: null } }],
      },
      select: { type: true, title: true, coveredBy: true },
    });
  }

  addSpeaker(tx: Tx, data: Prisma.SpeakerRequestUncheckedCreateInput): Promise<unknown> {
    return tx.speakerRequest.create({ data });
  }

  /** Somebody who is still waiting for the floor. */
  findWaiting(tx: Tx, itemId: string, requestId: string, orCovered: boolean) {
    const finished = orCovered
      ? { OR: [{ finishedAt: null }, { coveredBy: { not: null } }] }
      : { finishedAt: null };
    return tx.speakerRequest.findFirst({
      where: { id: requestId, itemId, calledAt: null, ...finished },
    });
  }

  removeSpeaker(tx: Tx, requestId: string): Promise<unknown> {
    return tx.speakerRequest.delete({ where: { id: requestId } });
  }

  /** Takes a question off the list, with who covered it or why the chair rejected it. */
  settleQuestion(tx: Tx, requestId: string, outcome: QuestionOutcome, now: Date): Promise<unknown> {
    const data = { ...outcome, finishedAt: now };
    return tx.speakerRequest.update({ where: { id: requestId }, data });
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

  // --- Procedural proposals --------------------------------------------------------------------

  isConfirmedDelegate(eventId: string, userId: string): Promise<boolean> {
    return isConfirmedDelegate(this.prisma, eventId, userId);
  }

  /** What still has to be dealt with, and what was decided during this item. */
  listMotions(eventId: string, itemId: string): Promise<MotionRow[]> {
    return this.prisma.motion.findMany({
      where: {
        eventId,
        OR: [{ status: { in: ACTIVE_MOTIONS } }, { status: { in: DECIDED_MOTIONS }, itemId }],
      },
      include: MOTION_INCLUDE,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  storedRules() {
    return this.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { gaRules: true, majorities: true, timezone: true },
    });
  }

  findMotion(tx: Tx, eventId: string, id: string): Promise<MotionRow | null> {
    return tx.motion.findFirst({ where: { id, eventId }, include: MOTION_INCLUDE });
  }

  async hasMotion(tx: Tx, where: Prisma.MotionWhereInput): Promise<boolean> {
    return (await tx.motion.count({ where })) > 0;
  }

  addMotion(tx: Tx, data: Prisma.MotionUncheckedCreateInput): Promise<unknown> {
    return tx.motion.create({ data });
  }

  updateMotion(tx: Tx, id: string, data: Prisma.MotionUncheckedUpdateInput): Promise<unknown> {
    return tx.motion.update({ where: { id }, data });
  }

  /** Keeps the agenda as it is now, before anybody changes it because of this motion. */
  async keepAgendaBefore(tx: Tx, { id, eventId }: MotionRow): Promise<void> {
    const itemsBefore = await this.listChangeItems(eventId, tx);
    await tx.agendaChange.create({ data: { eventId, motionId: id, itemsBefore } });
  }

  /** Only now copies the text, so that a proposal without a decision is deleted with its motion. */
  async adoptAgendaChange(tx: Tx, { id, text }: MotionRow, adoptedAt: Date): Promise<void> {
    await tx.agendaChange.updateMany({
      where: { motionId: id },
      data: { reason: text, adoptedAt },
    });
  }

  async dropAgendaChange(tx: Tx, motionId: string): Promise<void> {
    await tx.agendaChange.deleteMany({ where: { motionId } });
  }

  async wasChanged(eventId: string): Promise<boolean> {
    const where = { eventId, adoptedAt: { not: null } };
    return (await this.prisma.agendaChange.findFirst({ where, select: { id: true } })) !== null;
  }

  /** What the assembly adopted, the last one first. */
  listChanges(eventId: string) {
    return this.prisma.agendaChange.findMany({
      where: { eventId, adoptedAt: { not: null } },
      orderBy: { adoptedAt: 'desc' },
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

  findLastPublication(eventId: string, tx: Tx = this.prisma) {
    return tx.agendaPublication.findFirst({
      where: { eventId },
      select: { stage: true, publishedAt: true },
      orderBy: { publishedAt: 'desc' },
    });
  }

  listPublications(eventId: string) {
    return this.prisma.agendaPublication.findMany({
      where: { eventId },
      orderBy: { publishedAt: 'desc' },
    });
  }

  addPublication(
    tx: Tx,
    eventId: string,
    stage: AgendaStage,
    items: PublishedAgendaItem[],
  ): Promise<unknown> {
    return tx.agendaPublication.create({ data: { eventId, stage, items } });
  }

  /** The agenda in the form in which a publication keeps it. */
  async listPublishedItems(eventId: string, tx: Tx = this.prisma): Promise<PublishedAgendaItem[]> {
    const items = await tx.agendaItem.findMany({
      where: { eventId },
      select: { ...CHANGE_ITEM_SELECT, description: true, context: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    return items.map((item) => ({ ...item, startsAt: iso(item.startsAt) }));
  }

  // --- Amendments to the provisional agenda ----------------------------------------------------

  listAmendments(eventId: string) {
    return this.prisma.agendaAmendment.findMany({
      where: { eventId },
      include: { user: { select: USER_SUMMARY_SELECT } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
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

  deleteAmendment(tx: Tx, id: string): Promise<unknown> {
    return tx.agendaAmendment.delete({ where: { id } });
  }

  /** Everybody with an account: the app does not know yet who will take part. */
  async listMemberIds(): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: { isBanned: false, lastLoginAt: { not: null } },
      select: { id: true },
    });
    return users.map((user) => user.id);
  }

  listEventsAfter(day: string): Promise<GaEvent[]> {
    return this.prisma.gaEvent.findMany({
      where: { archivedAt: null, startsOn: { gt: new Date(day) } },
    });
  }

  addObjection(tx: Tx, motionId: string, userId: string): Promise<unknown> {
    const key = { motionId, userId };
    return tx.motionObjection.upsert({
      where: { motionId_userId: key },
      create: key,
      update: {},
    });
  }

  removeObjection(tx: Tx, motionId: string, userId: string): Promise<unknown> {
    return tx.motionObjection.deleteMany({ where: { motionId, userId } });
  }

  async votingSessionExists(tx: Tx, id: string): Promise<boolean> {
    return (await tx.votingSession.count({ where: { id } })) > 0;
  }

  /** Gives whoever was speaking back the time that a procedural proposal took. */
  async resumeSpeaking(tx: Tx, itemId: string, suspendedAt: Date, now: Date): Promise<void> {
    const speaking = await tx.speakerRequest.findFirst({
      where: { itemId, calledAt: { lt: suspendedAt }, finishedAt: null },
    });
    if (!speaking?.calledAt) return;
    const calledAt = new Date(speaking.calledAt.getTime() + now.getTime() - suspendedAt.getTime());
    await tx.speakerRequest.update({ where: { id: speaking.id }, data: { calledAt } });
  }
}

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
