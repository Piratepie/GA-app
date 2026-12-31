import ExcelJS from 'exceljs';

/** Excel works the formula out again when somebody changes the file. */
export interface PercentageCell {
  formula: string;
  result: number;
}

export type CellValue = string | number | boolean | Date | PercentageCell | null;

const isPercentage = (value: CellValue | undefined): value is PercentageCell =>
  typeof value === 'object' && value !== null && 'formula' in value;

export interface SheetSpec {
  name: string;
  header: readonly string[];
  rows: ReadonlyArray<readonly CellValue[]>;
}

const MAX_COLUMN_WIDTH = 60;

/** Sheet names may not contain []:*?/\ and are limited to 31 characters. */
function safeSheetName(name: string): string {
  return name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet';
}

export async function buildXlsx(sheets: readonly SheetSpec[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  for (const spec of sheets) {
    const sheet = workbook.addWorksheet(safeSheetName(spec.name), {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.addRow([...spec.header]).font = { bold: true };
    for (const row of spec.rows) {
      sheet.addRow([...row]);
    }
    spec.header.forEach((title, index) => {
      const longest = spec.rows.reduce(
        (max, row) => Math.max(max, String(row[index] ?? '').length),
        title.length,
      );
      const column = sheet.getColumn(index + 1);
      column.width = Math.min(longest + 2, MAX_COLUMN_WIDTH);
      if (spec.rows.some((row) => row[index] instanceof Date)) {
        column.numFmt = 'yyyy-mm-dd hh:mm:ss';
      } else if (spec.rows.some((row) => isPercentage(row[index]))) {
        column.numFmt = '0.000%';
      }
    });
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function detectDelimiter(headerLine: string): string {
  const candidates = [',', ';', '\t'];
  return candidates.reduce((best, candidate) =>
    headerLine.split(candidate).length > headerLine.split(best).length ? candidate : best,
  );
}

/** RFC 4180 parser that also accepts the `;` and tab separators written by localised Excel. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text.split(/\r?\n/, 1)[0] ?? '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  const endRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = '';
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') {
        cell += ch;
      } else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        quoted = false;
      }
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      endRow();
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) endRow();
  return rows.filter((cells) => cells.some((value) => value.trim() !== ''));
}

/**
 * A date or a time as ISO text in whole seconds, because Excel keeps both as a fraction of a day. A
 * percentage as Excel shows it, such as `7.5%`, and not as the 0.075 that is in the file.
 */
function cellText(cell: ExcelJS.Cell): string {
  const value = cell.value;
  const result = value && typeof value === 'object' && 'result' in value ? value.result : value;
  if (typeof result === 'number' && cell.numFmt?.includes('%')) {
    return `${Number((result * 100).toPrecision(12))}%`;
  }
  if (!(result instanceof Date)) return cell.text ?? '';
  return new Date(Math.round(result.getTime() / 1000) * 1000).toISOString();
}

/** Reads the first worksheet as text. Throws when the buffer is not a valid .xlsx file. */
export async function parseXlsx(buffer: Buffer): Promise<string[][]> {
  const workbook = new ExcelJS.Workbook();
  const copy = new ArrayBuffer(buffer.byteLength);
  new Uint8Array(copy).set(buffer);
  await workbook.xlsx.load(copy);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const rows: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    for (let col = 1; col <= sheet.columnCount; col += 1) {
      cells.push(cellText(row.getCell(col)));
    }
    if (cells.some((value) => value.trim() !== '')) rows.push(cells);
  });
  return rows;
}
