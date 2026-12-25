import type { CalendarItemDto, CalendarSource } from '@ga-app/shared';

type Text = string | { one: string; other: string };

/**
 * The titles of automatic items for calendars outside the app, which cannot use the translation
 * file of the web app. A test checks that they are the same as there.
 */
export const AUTOMATIC_TITLES: Record<Exclude<CalendarSource, 'MANUAL' | 'GOOGLE'>, Text> = {
  ASSEMBLY: '{{name}} starts',
  PROPOSALS_BOARD: 'Last day for the board to propose changes to the Statutes or Internal Rules',
  PROPOSALS_GENERAL: 'Last day to submit proposals',
  PROPOSALS_AMENDMENT: 'Last day to submit amendments',
  OPPORTUNITY: {
    one: 'Applications close: {{name}}',
    other: 'Applications close for {{count}} opportunities',
  },
  OPPORTUNITY_OPENS: {
    one: 'Applications open: {{name}}',
    other: 'Applications open for {{count}} opportunities',
  },
  TOPIC: { one: 'Questions close: {{name}}', other: 'Questions close for {{count}} topics' },
  TOPIC_OPENS: { one: 'Questions open: {{name}}', other: 'Questions open for {{count}} topics' },
  VOTE_OPENS: { one: 'Voting opens: {{name}}', other: 'Voting opens for {{count}} votes' },
  LIVE_TOPIC: { one: 'Live session: {{name}}', other: '{{count}} live sessions' },
};
export const NO_TITLE = 'Event without a title';

export function titleOf({ source, name, links }: CalendarItemDto): string {
  if (source === 'MANUAL' || source === 'GOOGLE') return name || NO_TITLE;
  const text = AUTOMATIC_TITLES[source];
  const count = links.length || 1;
  const chosen = typeof text === 'string' ? text : count === 1 ? text.one : text.other;
  // Not a text as the second argument: a name with a dollar sign would change
  return chosen.replace('{{name}}', () => name).replace('{{count}}', String(count));
}
