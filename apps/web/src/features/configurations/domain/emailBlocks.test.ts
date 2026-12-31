import { describe, expect, it } from 'vitest';
import { readEmailBlocks, writeEmailBlocks } from './emailBlocks';

describe('visual email blocks', () => {
  it('updates text and a button without rewriting custom blocks, style or dynamic links', () => {
    const source =
      '<!-- <mj-text>Comment</mj-text> -->' +
      '<mj-head><mj-attributes><mj-text color="#321" /></mj-attributes></mj-head>' +
      '<mj-raw><mj-text>Raw</mj-text></mj-raw>' +
      '<mj-text color="red"><strong>Hello {{user}}</strong></mj-text>' +
      '<mj-text>{{#if detail}}<span style="color:red">{{detail}}</span>{{/if}}</mj-text>' +
      '<mj-text><a href="{{url}}">Open</a></mj-text>' +
      '<mj-button href="{{url}}">View &amp; edit</mj-button>';
    const blocks = readEmailBlocks(source);
    expect(blocks.map(({ kind, text }) => [kind, text])).toEqual([
      ['text', 'Hello {{user}}'],
      ['button', 'View & edit'],
    ]);
    const [text, button] = blocks;
    if (!text || !button) throw new Error('Expected editable text and button');
    expect(writeEmailBlocks(source, blocks, {})).toBe(source);
    expect(
      writeEmailBlocks(source, blocks, {
        [text.start]: '<p>Welcome <em>{{user}}</em></p>',
        [button.start]: 'Confirm <seat> & continue',
      }),
    ).toBe(
      source
        .replace('<strong>Hello {{user}}</strong>', '<p>Welcome <em>{{user}}</em></p>')
        .replace('View &amp; edit', 'Confirm &lt;seat&gt; &amp; continue'),
    );
  });
});
