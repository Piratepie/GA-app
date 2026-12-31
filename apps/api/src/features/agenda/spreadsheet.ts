import {
  dayIn,
  MAX_AGENDA_ITEMS,
  type PublishedAgendaItem,
  SaveAgendaItemSchema,
} from '@ga-app/shared';
import { badRequest } from '../../core/errors.js';
import { buildXlsx, parseCsv, parseXlsx } from '../../core/spreadsheet.js';
import type { AgendaItemDraft } from './repository.js';

const COLUMNS = ['Day', 'Start', 'Minutes', 'Item', 'Description', 'ID'] as const;
type Column = (typeof COLUMNS)[number];
const MAX_REPORTED_ERRORS = 20;

export interface AgendaFile {
  name: string;
  content: Buffer;
}

/** A row as somebody typed it, with the day and the time in a form that can be compared. */
interface AgendaRow {
  id: string;
  title: string;
  description: string;
  minutes: number | null;
  /** YYYY-MM-DD. A row without one is on the day of the row above it. */
  day: string | null;
  /** HH:MM */
  time: string | null;
}

/** The agenda as a file. It has the columns that an import needs, so it is the template as well. */
export function buildAgendaFile(
  items: readonly PublishedAgendaItem[],
  timeZone: string,
): Promise<Buffer> {
  const starts = plannedStarts(items);
  return buildXlsx([
    {
      name: 'Agenda',
      header: COLUMNS,
      rows: items.map((item, index) => {
        const start = starts[index];
        return [
          start ? dayIn(timeZone, start) : '',
          start ? timeIn(timeZone, start) : '',
          item.minutes,
          item.title,
          item.description,
          item.id,
        ];
      }),
    },
    {
      name: 'Instructions',
      header: ['Column', 'Meaning'],
      rows: [
        ['Day', 'Such as 2027-05-01. Empty: the day of the row above'],
        [
          'Start',
          `Such as 14:30, in the time zone ${timeZone}. Empty: when the item above it ends`,
        ],
        ['Minutes', 'How long it takes, a whole number. Can be empty'],
        ['Item', 'The title. Every row needs one'],
        ['Description', 'One or two lines. Can be empty'],
        ['ID', 'Leave this as it is, and empty for a new item. It keeps the links and materials'],
        ['', 'The rows are in the order of the agenda. An item that is not in the file is deleted'],
      ],
    },
  ]);
}

/** Reads the complete file or throws: an agenda is never imported partially. */
export async function readAgendaFile({ name, content }: AgendaFile): Promise<AgendaRow[]> {
  const [header = [], ...rows] = await readCells(name, content);
  const titles = header.map((title) => title.trim().toLowerCase());
  if (!titles.includes('item')) {
    throw badRequest('INVALID_FILE', 'Missing column in the first row: Item');
  }
  if (rows.length === 0) throw badRequest('INVALID_FILE', 'The file does not contain any items');
  if (rows.length > MAX_AGENDA_ITEMS) {
    throw badRequest('INVALID_FILE', `An agenda can have at most ${MAX_AGENDA_ITEMS} items`);
  }

  const problems: string[] = [];
  const result = rows.map((row, index): AgendaRow => {
    const cell = (column: Column) => (row[titles.indexOf(column.toLowerCase())] ?? '').trim();
    const refuse = (column: Column, reason: string) =>
      problems.push(`Row ${index + 2}, ${column}: ${reason}`);
    const minutes = cell('Minutes');
    const parsed = SaveAgendaItemSchema.pick({
      title: true,
      description: true,
      minutes: true,
    }).safeParse({
      title: cell('Item'),
      description: cell('Description'),
      minutes: minutes === '' ? null : Number(minutes),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const column = ({ title: 'Item', minutes: 'Minutes' } as const)[String(issue?.path[0])];
      refuse(column ?? 'Description', issue?.message ?? '');
    }
    const day = parseDay(cell('Day'));
    if (day === undefined) refuse('Day', 'write it as 2027-05-01');
    const time = parseTime(cell('Start'));
    if (time === undefined) refuse('Start', 'write it as 14:30');
    return {
      id: cell('ID'),
      title: '',
      description: '',
      minutes: null,
      ...parsed.data,
      day: day ?? null,
      time: time ?? null,
    };
  });
  if (problems.length > 0) {
    throw badRequest(
      'INVALID_FILE',
      `The file has ${problems.length} mistake(s); nothing was imported. ${problems[0]}`,
      { rows: problems.slice(0, MAX_REPORTED_ERRORS) },
    );
  }
  return result;
}

/** Finds the item that each row is about, by its ID or else by its title. Any other row is new. */
export function resolveAgendaRows(
  rows: readonly AgendaRow[],
  existing: readonly PublishedAgendaItem[],
  { timeZone, firstDay }: { timeZone: string; firstDay: string | null },
): AgendaItemDraft[] {
  const starts = plannedStarts(existing);
  const left = new Map(existing.map((item, index) => [item.id, { item, start: starts[index] }]));
  const take = (id: string | undefined) => {
    const found = id === undefined ? undefined : left.get(id);
    if (id !== undefined) left.delete(id);
    return found;
  };
  // First all IDs, so that a new row with the same title does not take the place of an item.
  const byId = rows.map(({ id }) => take(id));
  let day = firstDay;
  return rows.map(({ title, description, minutes, ...row }, index) => {
    const isSame = (other: string) => other.toLowerCase() === title.toLowerCase();
    const match =
      byId[index] ?? take([...left.values()].find(({ item }) => isSame(item.title))?.item.id);
    day = row.day ?? day;
    if (row.time && !day) {
      throw badRequest('INVALID_FILE', `Row ${index + 2}, Day: fill in the day of the first time`);
    }
    const start = row.time && day ? momentIn(timeZone, day, row.time) : null;
    // The file also has the times that follow from the item before. Those stay free to move along.
    const isUnchanged = start !== null && match?.start && minuteOf(start) === minuteOf(match.start);
    return {
      id: match?.item.id,
      title,
      description,
      minutes,
      startsAt: isUnchanged ? (match?.item.startsAt ?? null) : (start?.toISOString() ?? null),
    };
  });
}

async function readCells(name: string, content: Buffer): Promise<string[][]> {
  if (/\.csv$/i.test(name)) return parseCsv(content.toString('utf8'));
  try {
    return await parseXlsx(content);
  } catch {
    throw badRequest('INVALID_FILE', 'The file could not be read as an Excel (.xlsx) workbook');
  }
}

/** When each item starts if every item takes its minutes. */
function plannedStarts(items: readonly PublishedAgendaItem[]): (Date | null)[] {
  let previousEnd: Date | null = null;
  return items.map(({ startsAt, minutes }) => {
    const start: Date | null = startsAt ? new Date(startsAt) : previousEnd;
    previousEnd = start && minutes ? new Date(start.getTime() + minutes * 60_000) : null;
    return start;
  });
}

/** Null for an empty cell, and undefined for something else than a day. */
function parseDay(text: string): string | null | undefined {
  if (text === '') return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T|$)/.exec(text);
  const european = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(text);
  const [year, month, day] = iso ? iso.slice(1) : (european?.slice(1).reverse() ?? []);
  if (!year || !month || !day) return undefined;
  const result = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${result}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(result)
    ? result
    : undefined;
}

/** The same for a time. Excel gives one that it recognised as a moment on a day in 1899. */
function parseTime(text: string): string | null | undefined {
  if (text === '') return null;
  const match =
    /^(?:\d{4}-\d{2}-\d{2}T)?(\d{1,2})[:.](\d{2})(?::\d{2}(?:\.\d+)?Z?)?\s*([ap]m)?$/i.exec(text);
  const [, hours = '', minutes = '', half] = match ?? [];
  const hour = half ? (Number(hours) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0) : Number(hours);
  if (!match || hour > 23 || Number(minutes) > 59) return undefined;
  return `${String(hour).padStart(2, '0')}:${minutes}`;
}

/** A file has no seconds. */
const minuteOf = (moment: Date): number => Math.floor(moment.getTime() / 60_000);

const timeIn = (timeZone: string, moment: Date): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(moment);

/** The moment at which the clocks in a time zone show this day and time. */
function momentIn(timeZone: string, day: string, time: string): Date {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  const shownAt = (moment: number) =>
    Date.parse(`${dayIn(timeZone, new Date(moment))}T${timeIn(timeZone, new Date(moment))}:00Z`);
  // The second step is for a day on which the clock changes.
  const first = wanted - (shownAt(wanted) - wanted);
  return new Date(first - (shownAt(first) - wanted));
}
