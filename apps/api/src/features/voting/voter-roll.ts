import {
  MAX_VOTERS_PER_SESSION,
  VOTER_ROLL_COLUMNS,
  type VoterInput,
  VoterInputSchema,
} from '@ga-app/shared';
import { badRequest, conflict } from '../../core/errors.js';
import { buildXlsx, parseCsv, parseXlsx } from '../../core/spreadsheet.js';

type Column = (typeof VOTER_ROLL_COLUMNS)[number];
const MAX_REPORTED_ERRORS = 20;

export function buildVoterRollTemplate(): Promise<Buffer> {
  return buildXlsx([
    { name: 'Voters', header: VOTER_ROLL_COLUMNS, rows: [] },
    {
      name: 'Instructions',
      header: ['Column', 'Required', 'Meaning'],
      rows: [
        ['voterIdentifier', 'yes', 'Unique code of the seat, for example the section code'],
        ['label', 'yes', 'Unique name shown on the ballot and in the results'],
        ['weight', 'no', 'Whole number from 1 to 999999; always 1 in unweighted sessions'],
        ['holderUserId', 'no', 'ESN Accounts username of the person who votes with this seat'],
        ['holderEmail', 'no', 'Fallback: the seat is matched when this person first signs in'],
        ['isGuest', 'no', 'true for voters without an ESN account, who vote with a one-time code'],
      ],
    },
  ]);
}

function parseBoolean(value: string): boolean {
  return ['true', 'yes', '1', 'x'].includes(value.trim().toLowerCase());
}

async function readRows(buffer: Buffer, fileName: string): Promise<string[][]> {
  if (/\.csv$/i.test(fileName)) return parseCsv(buffer.toString('utf8'));
  try {
    return await parseXlsx(buffer);
  } catch {
    throw badRequest('INVALID_FILE', 'The file could not be read as an Excel (.xlsx) workbook');
  }
}

/** Parses a complete file or throws: a roll is never imported partially. */
export async function parseVoterRollFile(buffer: Buffer, fileName: string): Promise<VoterInput[]> {
  const [header, ...rows] = await readRows(buffer, fileName);
  const normalized = (header ?? []).map((title) => title.trim().toLowerCase());
  const columnIndex = new Map<Column, number>(
    VOTER_ROLL_COLUMNS.map((column) => [column, normalized.indexOf(column.toLowerCase())]),
  );
  const missing = (['voterIdentifier', 'label'] as const).filter(
    (column) => (columnIndex.get(column) ?? -1) < 0,
  );
  if (missing.length > 0) {
    throw badRequest('INVALID_FILE', `Missing column(s) in the first row: ${missing.join(', ')}`);
  }
  if (rows.length === 0) {
    throw badRequest('INVALID_FILE', 'The file does not contain any voters');
  }
  if (rows.length > MAX_VOTERS_PER_SESSION) {
    throw badRequest('INVALID_FILE', `A session can have at most ${MAX_VOTERS_PER_SESSION} voters`);
  }

  const voters: VoterInput[] = [];
  const errors: string[] = [];
  rows.forEach((row, index) => {
    const cell = (column: Column) => (row[columnIndex.get(column) ?? -1] ?? '').trim();
    const parsed = VoterInputSchema.safeParse({
      voterIdentifier: cell('voterIdentifier'),
      label: cell('label'),
      weight: cell('weight') === '' ? 1 : Number(cell('weight')),
      holderUserId: cell('holderUserId') || null,
      holderEmail: cell('holderEmail') || null,
      isGuest: parseBoolean(cell('isGuest')),
    });
    if (parsed.success) {
      voters.push(parsed.data);
    } else {
      const issue = parsed.error.issues[0];
      errors.push(`Row ${index + 2}: ${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`);
    }
  });
  if (errors.length > 0) {
    throw badRequest(
      'INVALID_FILE',
      `The file has ${errors.length} invalid row(s); nothing was imported. ${errors[0]}`,
      { rows: errors.slice(0, MAX_REPORTED_ERRORS) },
    );
  }
  return voters;
}

export function assertUniqueSeats(
  existing: ReadonlyArray<{ voterIdentifier: string; label: string }>,
  added: ReadonlyArray<{ voterIdentifier: string; label: string }>,
): void {
  const identifiers = new Set(existing.map((seat) => seat.voterIdentifier));
  const labels = new Set(existing.map((seat) => seat.label.toLowerCase()));
  for (const seat of added) {
    if (identifiers.has(seat.voterIdentifier)) {
      throw conflict(
        'DUPLICATE_VOTER',
        `Voter identifier "${seat.voterIdentifier}" is already used`,
      );
    }
    if (labels.has(seat.label.toLowerCase())) {
      throw conflict('DUPLICATE_VOTER', `Voter label "${seat.label}" is already used`);
    }
    identifiers.add(seat.voterIdentifier);
    labels.add(seat.label.toLowerCase());
  }
}
