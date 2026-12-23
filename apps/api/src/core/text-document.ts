export interface TextPart {
  text: string;
  bold?: boolean;
  italic?: boolean;
  /** For what somebody still has to fill in: yellow in Word, bold in Markdown. */
  highlight?: boolean;
  /** An https address. */
  link?: string;
}
/** A plain string is ordinary text. */
export type Text = string | ReadonlyArray<string | TextPart>;

export type Block =
  | { type: 'title' | 'subtitle'; text: Text }
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  /** `keepWithNext` keeps it on the same page as what follows. */
  | { type: 'paragraph'; text: Text; keepWithNext?: boolean }
  | { type: 'bullets'; items: readonly Text[] }
  | {
      type: 'table';
      header: readonly string[];
      /** The share of each column in the width of the page. */
      widths: readonly number[];
      rows: ReadonlyArray<readonly Text[]>;
    }
  | { type: 'pageBreak' };

/** A document that `word.ts` and `markdown.ts` can both write. */
export interface TextDocument {
  title: string;
  /** Next to the page number on every page. Markdown has no pages. */
  footer: string;
  blocks: readonly Block[];
}

/** People paste control characters by accident, and Word refuses to open a file that has them. */
export function withoutControlCharacters(text: string): string {
  return [...text.toWellFormed()]
    .filter((char) => char >= ' ' || char === '\n' || char === '\t')
    .join('');
}
