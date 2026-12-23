/**
 * Every part of the app has its own ESN colour, like the chapters of the Visual Identity Manual.
 * With the dark blue of buttons and links that makes two colours per screen. The colour is only
 * decoration: never use it to tell people something.
 */
const SECTION_COLORS: Readonly<Record<string, string>> = {
  agenda: 'bg-esn-orange',
  now: 'bg-esn-orange',
  news: 'bg-esn-pink',
  calendar: 'bg-esn-cyan',
  proposals: 'bg-esn-green',
  topics: 'bg-esn-cyan',
  opportunities: 'bg-esn-orange',
  voting: 'bg-esn-pink',
  decisions: 'bg-esn-green',
};

export function sectionColor(pathname: string): string {
  return SECTION_COLORS[pathname.split('/')[1] ?? ''] ?? 'bg-esn-dark-blue';
}
