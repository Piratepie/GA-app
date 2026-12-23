import {
  DECISION_IMPORT_COLUMNS,
  type SavePastDecisionInput,
  SavePastDecisionSchema,
} from '@ga-app/shared';
import { badRequest } from '../../core/errors.js';
import { buildXlsx, parseCsv, parseXlsx } from '../../core/spreadsheet.js';

type Column = (typeof DECISION_IMPORT_COLUMNS)[number];
const REQUIRED = ['date', 'assembly', 'title'] as const satisfies readonly Column[];
const MAX_ROWS = 5_000;
const MAX_REPORTED_ERRORS = 20;

export function buildDecisionsTemplate(): Promise<Buffer> {
  return buildXlsx([
    { name: 'Decisions', header: DECISION_IMPORT_COLUMNS, rows: [] },
    {
      name: 'Instructions',
      header: ['Column', 'Required', 'Meaning'],
      rows: [
        ['date', 'yes', 'Day of the decision, such as 2024-05-18 or 18/05/2024 (day first)'],
        ['assembly', 'yes', 'Name of the assembly, written the same way in every row'],
        ['title', 'yes', 'What was decided, in one line'],
        ['kind', 'no', 'Statutes, Internal Rules, Election or Other; empty is Other'],
        ['outcome', 'no', 'Adopted or Rejected; leave empty for an election'],
        ['result', 'no', 'The result in words, for example who was elected'],
        ['inFavour', 'no', 'Number of votes in favour'],
        ['against', 'no', 'Number of votes against'],
        ['abstentions', 'no', 'Number of abstentions'],
        ['text', 'no', 'The full text that was decided'],
        ['sourceUrl', 'no', 'Link to the minutes, starting with https://'],
      ],
    },
  ]);
}

async function readRows(buffer: Buffer, fileName: string): Promise<string[][]> {
  if (/\.csv$/i.test(fileName)) return parseCsv(buffer.toString('utf8'));
  try {
    return await parseXlsx(buffer);
  } catch {
    throw badRequest('INVALID_FILE', 'The file could not be read as an Excel (.xlsx) workbook');
  }
}

/** Reads a complete file or throws: it is never imported partially. */
export async function parseDecisionsFile(
  buffer: Buffer,
  fileName: string,
): Promise<SavePastDecisionInput[]> {
  const [header, ...rows] = await readRows(buffer, fileName);
  const titles = (header ?? []).map((title) => title.trim().toLowerCase());
  const indexOf = (column: Column) => titles.indexOf(column.toLowerCase());
  const missing = REQUIRED.filter((column) => indexOf(column) < 0);
  if (missing.length > 0) {
    throw badRequest('INVALID_FILE', `Missing column(s) in the first row: ${missing.join(', ')}`);
  }
  if (rows.length === 0) throw badRequest('INVALID_FILE', 'The file does not have any decisions');
  if (rows.length > MAX_ROWS) {
    throw badRequest('INVALID_FILE', `A file can have at most ${MAX_ROWS} decisions`);
  }

  const decisions: SavePastDecisionInput[] = [];
  const errors: string[] = [];
  rows.forEach((row, index) => {
    const cell = (column: Column) => (row[indexOf(column)] ?? '').trim();
    const count = (column: Column) => (cell(column) === '' ? null : Number(cell(column)));
    const parsed = SavePastDecisionSchema.safeParse({
      decidedOn: toDay(cell('date')),
      assembly: cell('assembly'),
      title: cell('title'),
      kind: toKey(cell('kind')) || 'OTHER',
      outcome: toKey(cell('outcome')) || null,
      result: cell('result'),
      inFavour: count('inFavour'),
      against: count('against'),
      abstentions: count('abstentions'),
      text: cell('text'),
      sourceUrl: cell('sourceUrl') || null,
    });
    if (parsed.success) {
      decisions.push(parsed.data);
    } else {
      const issue = parsed.error.issues[0];
      const field = String(issue?.path[0] ?? '').replace('decidedOn', 'date');
      errors.push(`Row ${index + 2}: ${field}: ${issue?.message ?? ''}`);
    }
  });
  if (errors.length > 0) {
    throw badRequest(
      'INVALID_FILE',
      `The file has ${errors.length} invalid row(s); nothing was imported. ${errors[0]}`,
      { rows: errors.slice(0, MAX_REPORTED_ERRORS) },
    );
  }
  return decisions;
}

/** "Internal Rules" as people type it to INTERNAL_RULES. */
const toKey = (text: string) => text.toUpperCase().replace(/[\s_-]+/g, '_');

/** As YYYY-MM-DD. What is not a day comes back as it is, and is refused after that. */
function toDay(text: string): string {
  const dayFirst = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(text);
  if (dayFirst) {
    const [, day = '', month = '', year = ''] = dayFirst;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  // A real date cell in Excel arrives as text such as "Sat May 18 2024 00:00:00 GMT+0000".
  if (/^[A-Z][a-z]{2} [A-Z][a-z]{2} \d/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10);
  }
  return text;
}
