import {
  MAX_VOTERS_PER_SESSION,
  VOTER_ROLL_COLUMNS,
  type VoterInput,
  VoterInputSchema,
} from '@ga-app/shared';
import { badRequest, conflict } from '../../core/errors.js';
import { buildXlsx, type CellValue, parseCsv, parseXlsx } from '../../core/spreadsheet.js';
import { readWeights } from './voter-roll-weights.js';

type Column = (typeof VOTER_ROLL_COLUMNS)[number];
const MAX_REPORTED_ERRORS = 20;

/** What a column can also be called, such as in the voter lists of the previous app. */
const OTHER_TITLES: Partial<Record<Column, readonly string[]>> = {
  label: ['name'],
  weight: ['voteweight'],
  weightPercentage: ['weight%', 'voteweight%', 'percentage', '%'],
  holderEmail: ['email'],
};

export interface VoterRoll {
  voters: VoterInput[];
  /** The weights come from percentages, so they only mean something next to each other. */
  areShares: boolean;
}

/** The two cells that say how many votes a seat has, for a sheet with the weight in column C. */
export function weightCells(weight: number, row: number, totalWeight: number): CellValue[] {
  return [weight, { formula: `C${row}/SUM(C:C)`, result: totalWeight && weight / totalWeight }];
}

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
        [
          'weightPercentage',
          'no',
          'Instead of weight: the part of all votes, such as 7.5%. Together they are 100%',
        ],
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
export async function parseVoterRollFile(buffer: Buffer, fileName: string): Promise<VoterRoll> {
  const [header, ...rows] = await readRows(buffer, fileName);
  const normalized = (header ?? []).map((title) => title.toLowerCase().replace(/[^a-z%]/g, ''));
  const columnIndex = new Map<Column, number>(
    VOTER_ROLL_COLUMNS.map((column) => {
      const titles = [column.toLowerCase(), ...(OTHER_TITLES[column] ?? [])];
      return [column, normalized.findIndex((title) => titles.includes(title))];
    }),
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

  const cellOf = (row: readonly string[], column: Column) =>
    (row[columnIndex.get(column) ?? -1] ?? '').trim();
  const { weights, areShares } = readWeights(
    rows.map((row) => ({
      weight: cellOf(row, 'weight'),
      percentage: cellOf(row, 'weightPercentage'),
    })),
  );
  const voters: VoterInput[] = [];
  const errors: string[] = [];
  rows.forEach((row, index) => {
    const cell = (column: Column) => cellOf(row, column);
    const parsed = VoterInputSchema.safeParse({
      voterIdentifier: cell('voterIdentifier'),
      label: cell('label'),
      weight: weights[index],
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
  return { voters, areShares };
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
