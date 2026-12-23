import {
  type Block,
  type Text,
  type TextDocument,
  withoutControlCharacters,
} from './text-document.js';

/** What people typed must not turn into formatting, so everything with a meaning is escaped. */
function escapeMarkdown(text: string): string {
  return (
    withoutControlCharacters(text)
      .replace(/[\\`*_<>[\]|~]/g, '\\$&')
      .replace(/&(?=#?\w+;)/g, '\\&')
      // Only at the start of a line: a heading, a list or a line across the page.
      .replace(/^(\s*)([#+=-])/gm, '$1\\$2')
      .replace(/^(\s*\d+)([.)])(?=\s|$)/gm, '$1\\$2')
  );
}

/** Spaces have to stay outside the stars, or the stars are shown as they are. */
function wrap(text: string, mark: string): string {
  const [, before = '', content = '', after = ''] = /^(\s*)(.*?)(\s*)$/s.exec(text) ?? [];
  return content ? `${before}${mark}${content}${mark}${after}` : text;
}

function toInline(text: Text, lineBreak: string): string {
  const parts = typeof text === 'string' ? [text] : text;
  return parts
    .map((entry) => {
      if (typeof entry === 'string') return escapeMarkdown(entry);
      // A note between brackets is easier to find and read without backslashes.
      let result = entry.highlight
        ? withoutControlCharacters(entry.text)
        : escapeMarkdown(entry.text);
      if (entry.bold || entry.highlight) result = wrap(result, '**');
      if (entry.italic) result = wrap(result, '*');
      return entry.link ? `[${result}](<${encodeURI(entry.link)}>)` : result;
    })
    .join('')
    .trim()
    .replace(/\s*\n\s*/g, lineBreak);
}

const inParagraph = (text: Text) => toInline(text, '  \n');
const onOneLine = (text: Text) => toInline(text, ' ');

function toTable({ header, rows }: Extract<Block, { type: 'table' }>): string {
  const toRow = (cells: readonly Text[]) => `| ${cells.map(onOneLine).join(' | ')} |`;
  return [toRow(header), `|${' --- |'.repeat(header.length)}`, ...rows.map(toRow)].join('\n');
}

function toMarkdown(block: Block): string {
  switch (block.type) {
    case 'title':
      return `# ${onOneLine(block.text)}`;
    case 'subtitle':
    case 'paragraph':
      return inParagraph(block.text);
    case 'heading':
      // The title is the only heading of the first level.
      return `${'#'.repeat(block.level + 1)} ${onOneLine(block.text)}`;
    case 'bullets':
      return block.items.map((item) => `- ${onOneLine(item)}`).join('\n');
    case 'table':
      return toTable(block);
    case 'pageBreak':
      return '---';
  }
}

/** Markdown with tables, as Google Docs, GitHub and most editors read it. */
export function buildMarkdown({ blocks }: Pick<TextDocument, 'blocks'>): string {
  return `${blocks.map(toMarkdown).join('\n\n')}\n`;
}
