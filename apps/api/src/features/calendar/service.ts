import {
  type CalendarEntryDto,
  type CalendarItemDto,
  type CalendarItemsDto,
  type CalendarLinkDto,
  CalendarLinkTypeSchema,
  type CalendarQuery,
  type CategoryColor,
  type LinkedCalendarQuery,
  type SaveCalendarEntryInput,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { toLink } from '../../core/db/links.js';
import { badRequest, notFound } from '../../core/errors.js';
import { sanitizeRichText } from '../../core/html.js';
import { planJob } from '../../core/jobs/plan.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { AppDeps } from '../../types.js';
import { automaticItems } from './automatic.js';
import { CALENDAR_REMINDERS_JOB } from './notifications.js';
import type {
  CalendarEntryRow,
  CalendarLinkRow,
  CalendarRepository,
  GoogleEventRow,
} from './repository.js';

type Settings = Awaited<ReturnType<CalendarRepository['findSettings']>>;

/** Whose links and drafts to show. */
type Viewer = Pick<CurrentUser, 'id' | 'permissions'>;

/** Somebody without extra rights and without anything of their own. */
const ANY_MEMBER: Viewer = { id: '', permissions: new Set() };

export class CalendarService {
  constructor(
    private readonly repo: CalendarRepository,
    private readonly deps: AppDeps,
  ) {}

  async list({ from, to }: CalendarQuery, user: CurrentUser): Promise<CalendarItemsDto> {
    const [items] = await Promise.all([
      this.itemsFor(user, { from: new Date(from), to: new Date(to) }),
      this.deps.statistics.recordRead('DEADLINES', null, user),
    ]);
    return { items };
  }

  /** What everybody who is signed in can see. */
  listForMembers(period: { from: Date; to: Date }): Promise<CalendarItemDto[]> {
    return this.itemsFor(ANY_MEMBER, period);
  }

  private async itemsFor(
    user: Viewer,
    period: { from: Date; to: Date },
  ): Promise<CalendarItemDto[]> {
    const settings = await this.repo.findSettings();
    const [rows, googleEvents, automatic] = await Promise.all([
      this.repo.listEntries(period),
      this.repo.listGoogleEvents(period),
      automaticItems(this.repo, settings, period, new Date()),
    ]);
    const items = [
      ...automatic,
      ...googleEvents.map(fromGoogle),
      ...rows.map((row) => toItem(row, user, settings)),
    ];
    return items.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }

  /** The entries that the team connected to one topic, opportunity, and so on. */
  async listLinkedTo(query: LinkedCalendarQuery, user: CurrentUser): Promise<CalendarItemsDto> {
    const [rows, settings] = await Promise.all([
      this.repo.listLinkedTo(query.type, query.id),
      this.repo.findSettings(),
    ]);
    return { items: rows.map((row) => toItem(row, user, settings)) };
  }

  async view(id: string, user: CurrentUser): Promise<CalendarEntryDto> {
    const row = await this.repo.findEntry(id);
    const googleEvent = row ? null : await this.repo.findGoogleEvent(id);
    if (googleEvent) {
      const { description } = googleEvent;
      return {
        ...fromGoogle(googleEvent),
        description,
        notifyScheduledAt: null,
        notifiedAt: null,
      };
    }
    if (!row) throw notFound('CALENDAR_ENTRY_NOT_FOUND', 'Calendar entry not found');
    await this.deps.statistics.recordRead('DEADLINES', id, user);
    return this.toEntry(row, user);
  }

  async create(input: SaveCalendarEntryInput, user: CurrentUser): Promise<CalendarEntryDto> {
    return this.saved(await this.repo.createEntry(await this.checked(input)), user);
  }

  async update(
    id: string,
    input: SaveCalendarEntryInput,
    user: CurrentUser,
  ): Promise<CalendarEntryDto> {
    return this.saved(await this.repo.updateEntry(id, await this.checked(input)), user);
  }

  delete(id: string): Promise<void> {
    return this.repo.deleteEntry(id);
  }

  private async saved(row: CalendarEntryRow, user: CurrentUser): Promise<CalendarEntryDto> {
    await planJob(this.deps, CALENDAR_REMINDERS_JOB, row.notifyScheduledAt);
    return this.toEntry(row, user);
  }

  private async toEntry(row: CalendarEntryRow, user: CurrentUser): Promise<CalendarEntryDto> {
    return {
      ...toItem(row, user, await this.repo.findSettings()),
      description: row.description,
      notifyScheduledAt: iso(row.notifyScheduledAt),
      notifiedAt: iso(row.notifiedAt),
    };
  }

  private async checked(input: SaveCalendarEntryInput): Promise<SaveCalendarEntryInput> {
    const links = [
      ...new Map(input.links.map((link) => [`${link.type}:${link.id}`, link])).values(),
    ];
    for (const type of CalendarLinkTypeSchema.options) {
      const ids = links.filter((link) => link.type === type).map(({ id }) => id);
      if (ids.length > 0 && (await this.repo.countExisting(type, ids)) !== ids.length) {
        throw badRequest('LINKED_ITEM_NOT_FOUND', 'Something that is linked does not exist');
      }
    }
    const dates = input.isAllDay
      ? { startsAt: startOfDay(input.startsAt), endsAt: input.endsAt && startOfDay(input.endsAt) }
      : {};
    return { ...input, ...dates, links, description: sanitizeRichText(input.description) };
  }
}

const startOfDay = (value: string) => `${new Date(value).toISOString().slice(0, 10)}T00:00:00.000Z`;

function fromGoogle(row: GoogleEventRow): CalendarItemDto {
  return {
    id: row.id,
    source: 'GOOGLE',
    type: row.calendar.type,
    name: row.name,
    startsAt: iso(row.startsAt),
    endsAt: iso(row.endsAt),
    isAllDay: row.isAllDay,
    location: row.location,
    target: '',
    action: '',
    actionColor: null,
    eventId: null,
    eventName: null,
    calendarName: row.calendar.name,
    links: [],
  };
}

function toItem(row: CalendarEntryRow, user: Viewer, settings: Settings): CalendarItemDto {
  const now = new Date();
  const links = row.links.flatMap((link) => toCalendarLink(link, user, settings, now) ?? []);
  return {
    id: row.id,
    source: 'MANUAL',
    type: row.type,
    name: row.name,
    startsAt: iso(row.startsAt),
    endsAt: iso(row.endsAt),
    isAllDay: row.isAllDay,
    location: row.location,
    target: row.target ?? '',
    action: row.action ?? '',
    actionColor: row.actionColor as CategoryColor | null,
    eventId: row.eventId,
    eventName: row.event?.name ?? null,
    calendarName: null,
    // Only the team needs to know that something is linked that people cannot open yet
    links: user.permissions.has('calendar.manage') ? links : links.filter(({ name }) => name),
  };
}

function toCalendarLink(
  row: CalendarLinkRow,
  user: Viewer,
  settings: Settings,
  now: Date,
): CalendarLinkDto | null {
  const { opportunity, topic, votingSession, communication, proposal } = row;
  const can = (permission: Parameters<typeof user.permissions.has>[0]) =>
    user.permissions.has(permission);
  const named = (
    type: CalendarLinkDto['type'],
    link: ReturnType<typeof toLink>,
    isHidden = false,
  ) => link && { ...link, type, name: isHidden ? null : link.name };

  return (
    named(
      'OPPORTUNITY',
      toLink(opportunity, can('opportunities.manage'), now),
      settings.hideOpportunities,
    ) ??
    named('TOPIC', toLink(topic, can('topics.manage'), now), settings.hideQATopics) ??
    named('VOTE', toLink(votingSession, can('voting.view'), now), settings.hideVoting) ??
    named(
      'COMMUNICATION',
      toLink(
        communication && {
          ...communication,
          publishedSince: communication.isDraft ? null : communication.date,
        },
        can('news.manage'),
        now,
      ),
    ) ??
    named(
      'PROPOSAL',
      proposal && {
        id: proposal.id,
        name:
          proposal.status === 'PUBLISHED' ||
          proposal.submittedById === user.id ||
          can('proposals.manage')
            ? proposal.title
            : null,
      },
      settings.hideProposals,
    )
  );
}
