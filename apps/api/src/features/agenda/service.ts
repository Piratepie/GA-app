import {
  type AddAgendaItemInput,
  AgendaChangeItemSchema,
  type AgendaChangesDto,
  type AgendaDto,
  type AgendaImportPreviewDto,
  type AgendaItemContextDto,
  type OrderAgendaInput,
  PublishedAgendaItemSchema,
  type SaveAgendaItemContextInput,
  type SaveAgendaItemInput,
  SaveAgendaItemSchema,
  type SetCurrentAgendaItemInput,
  type UpdateAgendaInput,
  type UpdateAgendaItemInput,
} from '@ga-app/shared';
import { iso, isoDay } from '../../core/dates.js';
import { toUserSummary } from '../../core/db/users.js';
import { badRequest, conflict, notFound } from '../../core/errors.js';
import { sanitizeRichText } from '../../core/html.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import { realtimeChannels } from '../../core/realtime/hub.js';
import type { Agenda, GaEvent } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';
import { AgendaAmendments } from './amendments.js';
import { ItemForMembersSchema, toChangeItem, toItemDto } from './mappers.js';
import { AgendaPublications } from './publications.js';
import type { AgendaItemDraft, AgendaItemRow, AgendaRepository, Tx } from './repository.js';
import {
  type AgendaFile,
  buildAgendaFile,
  readAgendaFile,
  resolveAgendaRows,
} from './spreadsheet.js';

export class AgendaService {
  readonly publications: AgendaPublications;
  readonly amendments: AgendaAmendments;

  constructor(
    private readonly repo: AgendaRepository,
    private readonly deps: Pick<AppDeps, 'prisma' | 'realtime' | 'notifier' | 'statistics'>,
  ) {
    this.publications = new AgendaPublications(repo, deps, (...args) => this.change(...args));
    this.amendments = new AgendaAmendments(repo, deps, (...args) => this.change(...args));
  }

  async get(eventId: string | undefined, actor: CurrentUser): Promise<AgendaDto> {
    const canManage = actor.permissions.has('agenda.manage');
    const event = eventId ? await this.repo.findEvent(eventId) : await this.repo.findCurrentEvent();
    if (!event && eventId) throw this.eventNotFound();

    const agenda = event ? await this.repo.findAgenda(event.id) : null;
    const isVisible = canManage || agenda?.isPublished === true;
    const items = event && isVisible ? await this.repo.listItems(event.id) : [];
    const currentItemId = isVisible ? (agenda?.currentItemId ?? null) : null;
    const publication = event && isVisible ? await this.repo.findLastPublication(event.id) : null;
    const now = new Date();
    return {
      event: event ? { id: event.id, name: event.name } : null,
      canManage,
      exists: agenda !== null,
      isPublished: agenda?.isPublished ?? false,
      publication: publication && {
        stage: publication.stage,
        publishedAt: iso(publication.publishedAt),
      },
      nextPublication:
        event && agenda && canManage
          ? await this.publications.next(event, agenda, publication?.stage ?? null, now)
          : null,
      streamUrl: isVisible ? (agenda?.streamUrl ?? null) : null,
      currentItemId,
      wasChanged: event && isVisible ? await this.repo.wasChanged(event.id) : false,
      items: items.map((item) => toItemDto(item, actor, now)),
      now: now.toISOString(),
    };
  }

  /** For somebody who opens the agenda, and not for the answer to a change. */
  async read(eventId: string | undefined, actor: CurrentUser): Promise<AgendaDto> {
    const agenda = await this.get(eventId, actor);
    if (agenda.event && agenda.isPublished) {
      await this.deps.statistics.recordRead('AGENDA', null, actor);
    }
    return agenda;
  }

  /** What the team sent out, and each earlier agenda next to the one that followed it. */
  async listChanges(eventId: string, actor: CurrentUser): Promise<AgendaChangesDto> {
    if (!(await this.repo.findEvent(eventId))) throw this.eventNotFound();
    const canManage = actor.permissions.has('agenda.manage');
    if (!(await this.isVisible(eventId, actor))) {
      return { publications: [], now: [], changes: [], edits: [] };
    }
    const [publications, rows, now, edits] = await Promise.all([
      this.repo.listPublications(eventId),
      this.repo.listChanges(eventId),
      this.repo.listPublishedItems(eventId),
      canManage ? this.repo.listEdits(eventId) : [],
    ]);
    const schema = canManage ? PublishedAgendaItemSchema : ItemForMembersSchema;
    const forReader = (items: unknown) => schema.array().parse(items);
    const before = rows.map((row) => AgendaChangeItemSchema.array().parse(row.items));
    return {
      publications: publications.map(({ id, stage, publishedAt, items }) => ({
        id,
        stage,
        publishedAt: iso(publishedAt),
        items: forReader(items),
      })),
      now: forReader(now),
      changes: rows.map((row, index) => ({
        id: row.id,
        reason: row.reason ?? '',
        adoptedAt: row.validFrom.toISOString(),
        before: before[index] ?? [],
        after: before[index - 1] ?? now.map(toChangeItem),
      })),
      edits: edits.map(({ id, validFrom, editor, items }) => ({
        id,
        editedAt: validFrom.toISOString(),
        editor: editor && toUserSummary(editor).name,
        items: forReader(items),
      })),
    };
  }

  /** Only a draft that nobody has seen or used. Anything else is part of the records, and can be hidden. */
  delete(eventId: string, actor: CurrentUser): Promise<AgendaDto> {
    return this.change(eventId, actor, async (tx, agenda) => {
      if (agenda.isPublished || (await this.repo.wasUsed(tx, eventId))) {
        throw conflict('AGENDA_IN_USE', 'This agenda was already used. You can hide it instead');
      }
      await this.repo.deleteAgenda(tx, eventId);
    });
  }

  /** The agenda goes back to an earlier version. That is an edit too, so it can be undone. */
  restore(eventId: string, versionId: string, actor: CurrentUser): Promise<AgendaDto> {
    return this.edit(
      eventId,
      actor,
      async (tx) => {
        const version = await this.repo.findWholeVersion(tx, eventId, versionId);
        if (!version) throw notFound('AGENDA_VERSION_NOT_FOUND', 'This version does not exist');
        await this.replaceItems(
          tx,
          eventId,
          PublishedAgendaItemSchema.array().parse(version.items),
        );
      },
      true,
    );
  }

  // --- Excel -----------------------------------------------------------------------------------

  /** Without an agenda, whoever manages it gets an empty file to fill in. */
  async export(eventId: string, actor: CurrentUser): Promise<{ file: Buffer; name: string }> {
    const event = await this.repo.findEvent(eventId);
    if (!event) throw this.eventNotFound();
    if (!(await this.isVisible(eventId, actor))) {
      throw notFound('AGENDA_NOT_FOUND', 'This event has no agenda that you can see');
    }
    const [items, timeZone] = await Promise.all([
      this.repo.listPublishedItems(eventId),
      this.timeZone(),
    ]);
    return { file: await buildAgendaFile(items, timeZone), name: `${event.name} - agenda.xlsx` };
  }

  async previewImport(eventId: string, file: AgendaFile): Promise<AgendaImportPreviewDto> {
    const event = await this.repo.findEvent(eventId);
    if (!event) throw this.eventNotFound();
    const rows = await readAgendaFile(file);
    const existing = await this.repo.listPublishedItems(eventId);
    const items = resolveAgendaRows(rows, existing, await this.rowContext(event));
    const known = new Map(existing.map((item) => [item.id, item]));
    return {
      items: items.map((item, index) => ({
        context: '',
        ...(item.id && known.get(item.id)),
        ...item,
        id: item.id ?? `new-${index}`,
      })),
    };
  }

  /** The file is the whole agenda: what is not in it goes. */
  async import(eventId: string, file: AgendaFile, actor: CurrentUser): Promise<AgendaDto> {
    const event = await this.repo.findEvent(eventId);
    if (!event) throw this.eventNotFound();
    const rows = await readAgendaFile(file);
    const context = await this.rowContext(event);
    return this.edit(
      eventId,
      actor,
      async (tx) => {
        const existing = await this.repo.listPublishedItems(eventId, tx);
        await this.replaceItems(tx, eventId, resolveAgendaRows(rows, existing, context));
      },
      true,
    );
  }

  // --- Items -----------------------------------------------------------------------------------

  async addItem(
    eventId: string,
    input: AddAgendaItemInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    await this.assertLinksExist(input);
    return this.edit(eventId, actor, (tx) => this.repo.addItem(tx, eventId, input));
  }

  async updateItem(
    itemId: string,
    { previous, ...input }: UpdateAgendaItemInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    const changes = changesOf(previous, input);
    await this.assertLinksExist(changes);
    const eventId = await this.requireItemEvent(itemId);
    return this.edit(eventId, actor, async (tx) => {
      const now = await this.repo.findItemToEdit(tx, itemId);
      if (!now) throw this.itemNotFound();
      const others = changesOf(previous, now);
      const isOverwritten = ITEM_FIELDS.some(
        (field) => field in changes && field in others && changes[field] !== others[field],
      );
      if (isOverwritten) {
        throw conflict('AGENDA_ITEM_CHANGED', 'Somebody else changed this item in the meantime');
      }
      await this.repo.updateItem(tx, itemId, { ...now, ...changes });
    });
  }

  async getContext(itemId: string, actor: CurrentUser): Promise<AgendaItemContextDto> {
    return { content: (await this.requireVisibleItem(itemId, actor)).context };
  }

  async updateContext(
    itemId: string,
    { content, previous }: SaveAgendaItemContextInput,
    actor: CurrentUser,
  ): Promise<AgendaItemContextDto> {
    const item = await this.requireVisibleItem(itemId, actor);
    const context = sanitizeRichText(content);
    await this.edit(item.eventId, actor, async (tx) => {
      if (!(await this.repo.updateContext(tx, itemId, context, previous))) {
        throw conflict('CONTEXT_CHANGED', 'Somebody else changed this text in the meantime');
      }
    });
    return { content: context };
  }

  async deleteItem(itemId: string, actor: CurrentUser): Promise<AgendaDto> {
    const eventId = await this.requireItemEvent(itemId);
    return this.edit(eventId, actor, async (tx) => {
      const others = (await this.repo.itemIds(tx, eventId)).filter((id) => id !== itemId);
      await this.assertKeepsDiscussed(tx, eventId, others);
      await this.repo.deleteItem(tx, itemId);
    });
  }

  order(
    eventId: string,
    { itemIds, previous }: OrderAgendaInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    return this.edit(eventId, actor, async (tx) => {
      const existing = await this.repo.itemIds(tx, eventId);
      const isSameItems = [...existing].sort().join() === [...itemIds].sort().join();
      if (!isSameItems || existing.join() !== previous.join()) {
        throw conflict('AGENDA_CHANGED', 'Somebody else changed the agenda in the meantime');
      }
      await this.repo.orderItems(tx, itemIds);
    });
  }

  // --- During the assembly ---------------------------------------------------------------------

  update(eventId: string, input: UpdateAgendaInput, actor: CurrentUser): Promise<AgendaDto> {
    return this.change(eventId, actor, (tx) => this.repo.updateAgenda(tx, eventId, input));
  }

  setCurrent(
    eventId: string,
    { itemId, completePrevious }: SetCurrentAgendaItemInput,
    actor: CurrentUser,
  ): Promise<AgendaDto> {
    return this.change(eventId, actor, async (tx, agenda) => {
      if (itemId && !(await this.repo.itemIds(tx, eventId)).includes(itemId)) {
        throw this.itemNotFound();
      }
      const now = new Date();
      const previous = agenda.currentItemId;
      if (previous === itemId) return;
      if (previous && completePrevious) await this.repo.finishItem(tx, previous, now);
      if (itemId) await this.repo.startItem(tx, itemId, now);
      await this.repo.updateAgenda(tx, eventId, { currentItemId: itemId });
    });
  }

  /** Ticks an item off, or takes that back, without going to another one. */
  async tick(itemId: string, isDone: boolean, actor: CurrentUser): Promise<AgendaDto> {
    const eventId = await this.requireItemEvent(itemId);
    return this.change(eventId, actor, async (tx, { currentItemId }) => {
      const isCurrent = currentItemId === itemId;
      if (isDone) {
        await this.repo.finishItem(tx, itemId, new Date());
        if (isCurrent) await this.repo.updateAgenda(tx, eventId, { currentItemId: null });
      } else if (!isCurrent) {
        await this.repo.reopenItem(tx, itemId);
      }
    });
  }

  // --- Helpers ---------------------------------------------------------------------------------

  /** A change of the items by the team, which the history keeps. */
  private edit(
    eventId: string,
    actor: CurrentUser,
    fn: (tx: Tx, agenda: Agenda) => Promise<unknown>,
    /** Not one with the edits just before it. */
    isOwnVersion = false,
  ): Promise<AgendaDto> {
    return this.change(eventId, actor, async (tx, agenda) => {
      const before = await this.repo.listPublishedItems(eventId, tx);
      await fn(tx, agenda);
      await this.repo.keepEdit(tx, eventId, actor.id, before, isOwnVersion);
    });
  }

  /** What was discussed is on record, so no edit, file or earlier version takes it away. */
  private async assertKeepsDiscussed(tx: Tx, eventId: string, keptIds: readonly string[]) {
    const discussed = await this.repo.findDiscussedOutside(tx, eventId, keptIds);
    if (discussed) {
      throw conflict(
        'AGENDA_ITEM_DISCUSSED',
        `"${discussed.title}" was discussed already, so it has to stay on the agenda`,
      );
    }
  }

  private async replaceItems(
    tx: Tx,
    eventId: string,
    items: readonly AgendaItemDraft[],
  ): Promise<void> {
    const ids = items.flatMap(({ id }) => id ?? []);
    await this.assertKeepsDiscussed(tx, eventId, ids);
    await this.repo.replaceItems(tx, eventId, items);
  }

  private async timeZone(): Promise<string> {
    return (await this.repo.storedRules())?.timezone ?? 'UTC';
  }

  private async rowContext(event: GaEvent) {
    return { timeZone: await this.timeZone(), firstDay: isoDay(event.startsOn) };
  }

  private async isVisible(eventId: string, actor: CurrentUser): Promise<boolean> {
    return (
      actor.permissions.has('agenda.manage') ||
      (await this.repo.findAgenda(eventId))?.isPublished === true
    );
  }

  private async change(
    eventId: string,
    actor: CurrentUser,
    fn: (tx: Tx, agenda: Agenda) => Promise<unknown>,
  ): Promise<AgendaDto> {
    if (!(await this.repo.findEvent(eventId))) throw this.eventNotFound();
    await this.repo.withLockedAgenda(eventId, fn);
    this.deps.realtime.publish(realtimeChannels.agenda(eventId), 'agenda.updated', { eventId });
    const agenda = await this.get(eventId, actor);
    // A topic shows the time that is left, also when it stops being the current one. Its page does
    // not follow the agenda as well: that takes a connection.
    for (const topicId of new Set(agenda.items.flatMap(({ topic }) => topic?.id ?? []))) {
      this.deps.realtime.publish(realtimeChannels.topic(topicId), 'topic.updated', { topicId });
    }
    return agenda;
  }

  /** Members only see the items of a published agenda. */
  private async requireVisibleItem(itemId: string, actor: CurrentUser): Promise<AgendaItemRow> {
    const item = await this.repo.findItem(itemId);
    const isVisible =
      item &&
      (actor.permissions.has('agenda.manage') ||
        (await this.repo.findAgenda(item.eventId))?.isPublished);
    if (!isVisible) throw this.itemNotFound();
    return item;
  }

  private async requireItemEvent(itemId: string): Promise<string> {
    const eventId = await this.repo.findItemEvent(itemId);
    if (!eventId) throw this.itemNotFound();
    return eventId;
  }

  private async assertLinksExist(input: Partial<SaveAgendaItemInput>): Promise<void> {
    if (!(await this.repo.linksExist(input))) {
      throw badRequest('LINK_NOT_FOUND', 'What is linked does not exist any more');
    }
  }

  private eventNotFound() {
    return notFound('EVENT_NOT_FOUND', 'Event not found');
  }

  private itemNotFound() {
    return notFound('AGENDA_ITEM_NOT_FOUND', 'Agenda item not found');
  }
}

const ITEM_FIELDS = SaveAgendaItemSchema.keyof().options;

/** What somebody changed. The same moment can be written in more than one way. */
function changesOf(
  before: SaveAgendaItemInput,
  after: SaveAgendaItemInput,
): Partial<SaveAgendaItemInput> {
  const plain = (item: SaveAgendaItemInput) => ({
    ...item,
    startsAt: item.startsAt && new Date(item.startsAt).toISOString(),
  });
  const [old, now] = [plain(before), plain(after)];
  return Object.fromEntries(
    ITEM_FIELDS.filter((field) => old[field] !== now[field]).map((field) => [field, now[field]]),
  );
}
