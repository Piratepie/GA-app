import {
  type CalendarItemDto,
  type CalendarLinkDto,
  type CalendarSource,
  dayIn,
  parseGaRules,
  proposalDeadlines,
} from '@ga-app/shared';
import { isoDay } from '../../core/dates.js';
import type { CalendarRepository } from './repository.js';

type Settings = Awaited<ReturnType<CalendarRepository['findSettings']>>;

interface Moment {
  source: Exclude<CalendarSource, 'MANUAL'>;
  name: string;
  startsAt: Date;
  isAllDay?: boolean;
  event?: { id: string; name: string };
  link?: CalendarLinkDto;
}

/** Dates that follow from the rest of the app. Drafts and hidden modules stay out of it. */
export async function automaticItems(
  repo: CalendarRepository,
  settings: Settings,
  period: { from: Date; to: Date },
  now: Date,
): Promise<CalendarItemDto[]> {
  const [assemblies, opportunities, topics] = await Promise.all([
    repo.listAssemblies(),
    settings.hideOpportunities ? [] : repo.listClosingOpportunities(period, now),
    settings.hideQATopics ? [] : repo.listPlannedTopics(period, now),
  ]);
  const moments: Moment[] = [];

  for (const { startsOn, ...event } of assemblies) {
    const firstDay = isoDay(startsOn);
    if (!startsOn || !firstDay) continue;
    const allDay = { name: event.name, event, isAllDay: true };
    moments.push({ ...allDay, source: 'ASSEMBLY', startsAt: startsOn });
    if (settings.hideProposals) continue;
    const today = dayIn(settings.timezone, now);
    for (const deadline of proposalDeadlines(firstDay, parseGaRules(settings.gaRules), today)) {
      const startsAt = new Date(deadline.submitBy);
      moments.push({ ...allDay, source: `PROPOSALS_${deadline.type}`, startsAt });
    }
  }
  for (const { id, name, willCloseAt, closedAt } of opportunities) {
    if (!willCloseAt || isClosedBefore(closedAt, willCloseAt)) continue;
    const link = { type: 'OPPORTUNITY', id, name } as const;
    moments.push({ source: 'OPPORTUNITY', name, startsAt: willCloseAt, link });
  }
  for (const { id, name, event, type, willCloseAt, closedAt, shouldBeLiveAt } of topics) {
    const isLive = type === 'LIVE';
    const startsAt = isLive ? shouldBeLiveAt : willCloseAt;
    if (!startsAt || isClosedBefore(closedAt, startsAt)) continue;
    const link = { type: 'TOPIC', id, name } as const;
    moments.push({ source: isLive ? 'LIVE_TOPIC' : 'TOPIC', name, startsAt, event, link });
  }
  return grouped(moments.filter(({ startsAt }) => startsAt >= period.from && startsAt < period.to));
}

const isClosedBefore = (closedAt: Date | null, planned: Date) =>
  closedAt !== null && closedAt < planned;

/** Ten positions that close at the same moment are one item with ten links. */
function grouped(moments: Moment[]): CalendarItemDto[] {
  const items = new Map<string, CalendarItemDto>();
  for (const { source, name, startsAt, isAllDay = false, event, link } of moments) {
    const id = [source, startsAt.toISOString(), event?.id].filter(Boolean).join(':');
    const item = items.get(id);
    if (item) {
      if (link) item.links.push(link);
      continue;
    }
    items.set(id, {
      id,
      source,
      type: source === 'ASSEMBLY' || source === 'LIVE_TOPIC' ? 'EVENT' : 'DEADLINE',
      name,
      startsAt: startsAt.toISOString(),
      endsAt: null,
      isAllDay,
      location: '',
      target: '',
      action: '',
      actionColor: null,
      eventId: event?.id ?? null,
      eventName: event?.name ?? null,
      links: link ? [link] : [],
    });
  }
  return [...items.values()];
}
