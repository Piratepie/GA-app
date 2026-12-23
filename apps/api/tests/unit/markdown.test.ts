import { describe, expect, it } from 'vitest';
import { buildMarkdown } from '../../src/core/markdown.js';
import type { Block } from '../../src/core/text-document.js';

const write = (...blocks: Block[]) => buildMarkdown({ blocks });

describe('buildMarkdown', () => {
  it('keeps one heading for the title', () => {
    expect(
      write({ type: 'title', text: 'GA' }, { type: 'heading', level: 1, text: 'Decisions' }),
    ).toBe('# GA\n\n## Decisions\n');
  });

  it('keeps the spaces outside the stars', () => {
    const text = [
      { text: 'Quorum: ', bold: true },
      'reached ',
      { text: '[Note]', highlight: true },
    ];
    expect(write({ type: 'paragraph', text })).toBe('**Quorum:** reached **[Note]**\n');
  });

  it('shows what people typed as they typed it', () => {
    const text = '1. a_b *c* <b> [x](y)\n# no heading\n- no list\n& &amp; 3 > 2';
    expect(write({ type: 'paragraph', text })).toBe(
      '1\\. a\\_b \\*c\\* \\<b\\> \\[x\\](y)  \n\\# no heading  \n\\- no list  \n& \\&amp; 3 \\> 2\n',
    );
  });

  it('leaves percentages alone', () => {
    expect(write({ type: 'paragraph', text: '70.00%' })).toBe('70.00%\n');
  });

  it('keeps a table cell on one line and in its own column', () => {
    const rows = [['a | b\nc', '']];
    expect(write({ type: 'table', header: ['X', 'Y'], widths: [1, 1], rows })).toBe(
      '| X | Y |\n| --- | --- |\n| a \\| b c |  |\n',
    );
  });

  it('writes links and lists', () => {
    const link = { text: 'Statutes', link: 'https://ga.example/topics/1' };
    expect(write({ type: 'bullets', items: ['One', [link]] })).toBe(
      '- One\n- [Statutes](<https://ga.example/topics/1>)\n',
    );
  });
});
