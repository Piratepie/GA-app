import {
  MAX_NATIONAL_ORGANISATIONS,
  type NationalOrganisationDto,
  type SaveNationalOrganisationInput,
  SaveNationalOrganisationSchema,
} from '@ga-app/shared';
import { badRequest } from '../../core/errors.js';
import { buildXlsx, parseCsv, parseXlsx } from '../../core/spreadsheet.js';

const COLUMNS = ['Code', 'Country', 'Sections', 'Right to vote'] as const;
type Column = (typeof COLUMNS)[number];
const MAX_REPORTED_ERRORS = 20;

/** The list as a file. It has the columns that an import needs, so it is the template as well. */
export function buildOrganisationsFile(
  organisations: readonly NationalOrganisationDto[],
): Promise<Buffer> {
  return buildXlsx([
    {
      name: 'National Organisations',
      header: COLUMNS,
      rows: organisations.map((row) => [
        row.code,
        row.name,
        row.sectionCount,
        row.hasVotingRight ? 'yes' : 'no',
      ]),
    },
    {
      name: 'Instructions',
      header: ['Column', 'Meaning'],
      rows: [
        ['Code', 'The letters that the section codes start with, for example BE'],
        ['Country', 'The name of the country, written as in ESN Accounts'],
        ['Sections', 'The number of Sections, a whole number'],
        ['Right to vote', 'yes or no'],
      ],
    },
  ]);
}

/** Undefined for anything else, because guessing could take away or give a right to vote. */
function parseYesNo(value: string): boolean | undefined {
  const text = value.toLowerCase();
  if (['yes', 'true', '1'].includes(text)) return true;
  if (['no', 'false', '0'].includes(text)) return false;
  return undefined;
}

async function readRows(buffer: Buffer, fileName: string): Promise<string[][]> {
  if (/\.csv$/i.test(fileName)) return parseCsv(buffer.toString('utf8'));
  try {
    return await parseXlsx(buffer);
  } catch {
    throw badRequest('INVALID_FILE', 'The file could not be read as an Excel (.xlsx) workbook');
  }
}

/** Parses the complete file or throws: a list is never imported partially. */
export async function parseOrganisationsFile(
  buffer: Buffer,
  fileName: string,
): Promise<SaveNationalOrganisationInput[]> {
  const [header = [], ...rows] = await readRows(buffer, fileName);
  const titles = header.map((title) => title.trim().toLowerCase());
  const missing = COLUMNS.filter((column) => !titles.includes(column.toLowerCase()));
  if (missing.length > 0) {
    throw badRequest('INVALID_FILE', `Missing column(s) in the first row: ${missing.join(', ')}`);
  }
  if (rows.length === 0) {
    throw badRequest('INVALID_FILE', 'The file does not contain any National Organisations');
  }
  if (rows.length > MAX_NATIONAL_ORGANISATIONS) {
    throw badRequest(
      'INVALID_FILE',
      `The list can have at most ${MAX_NATIONAL_ORGANISATIONS} rows`,
    );
  }

  const organisations: SaveNationalOrganisationInput[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    const cell = (column: Column) => (row[titles.indexOf(column.toLowerCase())] ?? '').trim();
    const sections = cell('Sections');
    const parsed = SaveNationalOrganisationSchema.safeParse({
      code: cell('Code'),
      name: cell('Country'),
      sectionCount: sections === '' ? undefined : Number(sections),
      hasVotingRight: parseYesNo(cell('Right to vote')),
    });
    const where = `Row ${index + 2}`;
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const column = { code: 'Code', name: 'Country', sectionCount: 'Sections' }[
        String(issue?.path[0])
      ];
      problems.push(`${where}, ${column ?? 'Right to vote'}: ${issue?.message ?? ''}`);
    } else if (seen.has(parsed.data.code)) {
      problems.push(`${where}: the code ${parsed.data.code} is in the file twice`);
    } else {
      seen.add(parsed.data.code);
      organisations.push(parsed.data);
    }
  });
  if (problems.length > 0) {
    throw badRequest(
      'INVALID_FILE',
      `The file has ${problems.length} invalid row(s); nothing was imported. ${problems[0]}`,
      { rows: problems.slice(0, MAX_REPORTED_ERRORS) },
    );
  }
  return organisations;
}
