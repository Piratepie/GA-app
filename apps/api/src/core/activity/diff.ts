import type { ActivityChange } from '@ga-app/shared';

export type Value = string | number | boolean | Date | null | undefined;
/** Fields by name. Settings inside settings are fine; other lists are lists of text. */
export interface Values {
  [field: string]: Value | readonly string[] | Values;
}

const MAX_TEXT = 300;
const CONTEXT = 60;

function flatten(values: Values, prefix = ''): Map<string, Value | readonly string[]> {
  const result = new Map<string, Value | readonly string[]>();
  for (const [key, value] of Object.entries(values)) {
    const field = `${prefix}${key}`;
    if (isGroup(value)) {
      for (const [inner, innerValue] of flatten(value, `${field}.`)) result.set(inner, innerValue);
    } else {
      result.set(field, value);
    }
  }
  return result;
}

const isList = (value: unknown): value is readonly string[] => Array.isArray(value);
const isGroup = (value: Values[string]): value is Values =>
  typeof value === 'object' && value !== null && !isList(value) && !(value instanceof Date);

/** Nothing, for people: an empty text and "off" say no more than a field that is not there. */
const isEmpty = (value: unknown): boolean =>
  value === null || value === undefined || value === '' || value === false;

function toPlain(value: Value): string | number | boolean | null {
  if (value === undefined || value === null) return null;
  return value instanceof Date ? value.toISOString() : value;
}

/** The part of a text that is worth showing, without formatting, from just before `start`. */
function shorten(value: string | number | boolean | null, start: number) {
  if (typeof value !== 'string') return value;
  const text = value
    .slice(start)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const part = text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
  // Half an emoji at the cut is not valid text.
  return (start > 0 ? `…${part}` : part).toWellFormed();
}

/** Where to start showing two long texts, so that the first difference is in view. */
function startOf(from: unknown, to: unknown): number {
  if (typeof from !== 'string' || typeof to !== 'string') return 0;
  if (Math.max(from.length, to.length) <= MAX_TEXT) return 0;
  let same = 0;
  while (same < from.length && from[same] === to[same]) same += 1;
  return Math.max(0, same - CONTEXT);
}

/** What is different. Without `before` it is new, and without `after` it was deleted. */
export function changesBetween(before: Values | null, after: Values | null): ActivityChange[] {
  const old = flatten(before ?? {});
  const now = flatten(after ?? {});
  const changes: ActivityChange[] = [];
  for (const field of new Set([...old.keys(), ...now.keys()])) {
    const a = old.get(field);
    const b = now.get(field);
    if (isList(a) || isList(b)) {
      const from = isList(a) ? a : [];
      const to = isList(b) ? b : [];
      if (JSON.stringify(from) === JSON.stringify(to)) continue;
      changes.push({
        field,
        added: to.filter((item) => !from.includes(item)),
        removed: from.filter((item) => !to.includes(item)),
      });
      continue;
    }
    const from = toPlain(a);
    const to = toPlain(b);
    if (from === to || (isEmpty(from) && isEmpty(to))) continue;
    const start = startOf(from, to);
    const short = { from: shorten(from, start), to: shorten(to, start) };
    changes.push(short.from === short.to ? { field } : { field, ...short });
  }
  return changes;
}
