import type { GaEventDto } from '@ga-app/shared';

/** An event has a first day but no last one. No assembly takes longer than this. */
const LONGEST_ASSEMBLY_DAYS = 7;

/**
 * The assembly that is going on, or else the next one, or else the last one. Events without a date
 * only count when none has a date; then the newest wins.
 */
export function currentEvent(events: readonly GaEventDto[], now: Date): GaEventDto | undefined {
  const day = (daysAgo: number) =>
    new Date(now.getTime() - daysAgo * 24 * 60 * 60_000).toISOString().slice(0, 10);
  const today = day(0);
  const earliestStart = day(LONGEST_ASSEMBLY_DAYS - 1);
  const newestFirst = [...events].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const dated = newestFirst
    .flatMap((event) => (event.startsOn ? [{ event, startsOn: event.startsOn }] : []))
    .sort((a, b) => b.startsOn.localeCompare(a.startsOn));

  const started = dated.find(({ startsOn }) => startsOn <= today);
  if (started && started.startsOn >= earliestStart) return started.event;
  const next = dated.findLast(({ startsOn }) => startsOn > today);
  return (next ?? started)?.event ?? newestFirst[0];
}
