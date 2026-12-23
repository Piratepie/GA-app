import ExcelJS from 'exceljs';

export interface VoterRollRow {
  voterIdentifier: string;
  label: string;
  holderUserId?: string;
  holderEmail?: string;
  weight?: number;
  isGuest?: boolean;
}

export interface ParsedSheet {
  readonly headers: string[];
  readonly rows: Record<string, string | number | boolean | null>[];
  readonly rawRows: Array<Array<string | number | boolean | null>>;
}

export interface ParsedWorkbook {
  readonly sheetNames: string[];
  readonly sheets: Record<string, ParsedSheet>;
}

function normalizeCellValue(val: ExcelJS.CellValue): string | number | boolean | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return val;
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) {
      return normalizeCellValue(val.result as ExcelJS.CellValue);
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text;
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text).join('');
    }
  }
  return String(val);
}

export async function buildVoterRollXlsx(rows: VoterRollRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Voters');
  sheet.columns = [
    { header: 'voterIdentifier', key: 'voterIdentifier', width: 20 },
    { header: 'label', key: 'label', width: 28 },
    { header: 'weight', key: 'weight', width: 12 },
    { header: 'holderUserId', key: 'holderUserId', width: 24 },
    { header: 'holderEmail', key: 'holderEmail', width: 30 },
    { header: 'isGuest', key: 'isGuest', width: 10 },
  ];

  for (const row of rows) {
    sheet.addRow({
      voterIdentifier: row.voterIdentifier,
      label: row.label,
      weight: row.weight ?? 1,
      holderUserId: row.holderUserId ?? '',
      holderEmail: row.holderEmail ?? '',
      isGuest: row.isGuest ? 'true' : 'false',
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function buildVoterRollCsv(rows: VoterRollRow[]): Buffer {
  const header = 'voterIdentifier,label,weight,holderUserId,holderEmail,isGuest';
  const lines = rows.map((r) =>
    [
      r.voterIdentifier,
      r.label,
      String(r.weight ?? 1),
      r.holderUserId ?? '',
      r.holderEmail ?? '',
      r.isGuest ? 'true' : 'false',
    ]
      .map((cell) => `"${cell.replace(/"/g, '""')}"`)
      .join(','),
  );
  return Buffer.from([header, ...lines].join('\n'), 'utf8');
}

export async function parseXlsxBuffer(buffer: Buffer): Promise<ParsedWorkbook> {
  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  await workbook.xlsx.load(arrayBuffer as ArrayBuffer);

  const sheetNames: string[] = [];
  const sheets: Record<string, ParsedSheet> = {};

  for (const worksheet of workbook.worksheets) {
    sheetNames.push(worksheet.name);
    const rawRows: Array<Array<string | number | boolean | null>> = [];

    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: Array<string | number | boolean | null> = [];
      const colCount = Math.max(row.cellCount, row.actualCellCount);
      for (let col = 1; col <= colCount; col += 1) {
        cells.push(normalizeCellValue(row.getCell(col).value));
      }
      rawRows.push(cells);
    });

    const headerRow = rawRows[0] ?? [];
    const headers = headerRow.map((h) => (h === null ? '' : String(h).trim()));
    const rows: Record<string, string | number | boolean | null>[] = [];

    for (let r = 1; r < rawRows.length; r += 1) {
      const raw = rawRows[r] ?? [];
      const record: Record<string, string | number | boolean | null> = {};
      for (let c = 0; c < headers.length; c += 1) {
        const key = headers[c] ?? `col_${c}`;
        record[key] = raw[c] ?? null;
      }
      rows.push(record);
    }

    sheets[worksheet.name] = { headers, rows, rawRows };
  }

  return { sheetNames, sheets };
}
