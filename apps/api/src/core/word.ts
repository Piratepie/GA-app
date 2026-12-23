import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  Footer,
  HeadingLevel,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  type Block,
  type Text,
  type TextDocument,
  type TextPart,
  withoutControlCharacters,
} from './text-document.js';

// A4 with margins of 2 cm, in twentieths of a point.
const PAGE = { width: 11_906, height: 16_838, margin: 1_134 };
const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin;
const DARK_BLUE = '2E3192';
const LINK_BLUE = '0563C1';
const BULLETS = 'bullets';
const HEADINGS = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
} as const;

function toRuns(text: Text, isBold = false): Array<TextRun | ExternalHyperlink> {
  const parts = typeof text === 'string' ? [text] : text;
  return parts.flatMap((entry): Array<TextRun | ExternalHyperlink> => {
    const part: TextPart = typeof entry === 'string' ? { text: entry } : entry;
    const runs = withoutControlCharacters(part.text)
      .split('\n')
      .map(
        (line, index) =>
          new TextRun({
            text: line,
            ...(index > 0 ? { break: 1 } : {}),
            ...(part.bold || isBold ? { bold: true } : {}),
            ...(part.italic ? { italics: true } : {}),
            ...(part.highlight ? { highlight: 'yellow' as const } : {}),
            ...(part.link ? { color: LINK_BLUE, underline: {} } : {}),
          }),
      );
    return part.link ? [new ExternalHyperlink({ link: part.link, children: runs })] : runs;
  });
}

function toTable({ header, widths, rows }: Extract<Block, { type: 'table' }>): Table {
  const total = widths.reduce((sum, width) => sum + width, 0);
  const columnWidths = widths.map((width) => Math.floor((TEXT_WIDTH * width) / total));
  const toRow = (cells: readonly Text[], isHeader: boolean) =>
    new TableRow({
      tableHeader: isHeader,
      cantSplit: true,
      children: cells.map(
        (cell, index) =>
          new TableCell({
            width: { size: columnWidths[index] ?? 0, type: WidthType.DXA },
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            ...(isHeader ? { shading: { fill: 'E8E8F4' } } : {}),
            children: [new Paragraph({ spacing: { after: 0 }, children: toRuns(cell, isHeader) })],
          }),
      ),
    });
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: columnWidths.reduce((sum, width) => sum + width, 0), type: WidthType.DXA },
    columnWidths,
    rows: [toRow(header, true), ...rows.map((row) => toRow(row, false))],
  });
}

function toParagraphs(block: Block): Array<Paragraph | Table> {
  switch (block.type) {
    case 'title':
      return [new Paragraph({ heading: HeadingLevel.TITLE, children: toRuns(block.text) })];
    case 'subtitle':
      return [new Paragraph({ style: 'Subtitle', children: toRuns(block.text) })];
    case 'heading':
      return [new Paragraph({ heading: HEADINGS[block.level], children: toRuns(block.text) })];
    case 'paragraph':
      return [
        new Paragraph({ keepNext: block.keepWithNext ?? false, children: toRuns(block.text) }),
      ];
    case 'bullets':
      return block.items.map(
        (item) =>
          new Paragraph({
            numbering: { reference: BULLETS, level: 0 },
            spacing: { after: 60 },
            children: toRuns(item),
          }),
      );
    case 'table':
      // The empty paragraph keeps the text below away from the table.
      return [toTable(block), new Paragraph({ spacing: { after: 60 }, children: [] })];
    case 'pageBreak':
      return [new Paragraph({ pageBreakBefore: true, spacing: { after: 0 }, children: [] })];
  }
}

const headingStyle = (halfPoints: number, before: number) => ({
  run: { size: halfPoints, bold: true, color: DARK_BLUE },
  paragraph: { spacing: { before, after: 120 }, keepNext: true },
});

/** A document that opens in Word, Google Docs and LibreOffice, with real headings and tables. */
export function buildDocx({ title, footer, blocks }: TextDocument): Promise<Buffer> {
  const document = new Document({
    title: withoutControlCharacters(title),
    creator: '',
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 22, language: { value: 'en-GB' } },
          paragraph: { spacing: { after: 120 } },
        },
        title: headingStyle(52, 2_400),
        heading1: headingStyle(34, 360),
        heading2: headingStyle(28, 300),
        heading3: headingStyle(23, 200),
      },
      paragraphStyles: [{ id: 'Subtitle', name: 'Subtitle', basedOn: 'Normal', run: { size: 28 } }],
    },
    numbering: {
      config: [
        {
          reference: BULLETS,
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 500, hanging: 250 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.width, height: PAGE.height },
            margin: {
              top: PAGE.margin,
              bottom: PAGE.margin,
              left: PAGE.margin,
              right: PAGE.margin,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: `${withoutControlCharacters(footer)}, page `, size: 18 }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 18 }),
                ],
              }),
            ],
          }),
        },
        children: blocks.flatMap(toParagraphs),
      },
    ],
  });
  return Packer.toBuffer(document);
}
