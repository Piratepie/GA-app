import { describe, expect, it } from 'vitest';
import { compareTexts, type TextPart } from './compare';

const marked = (parts: TextPart[]) =>
  parts.map((part) => (part.isChanged ? `[${part.text}]` : part.text)).join('');

describe('compareTexts', () => {
  it('marks only what changed, and keeps both texts complete', () => {
    const current = 'Documents are sent 30 days before.\n\nMembers read them.';
    const proposed = 'Documents are sent 40 days before.\n\nMembers read them.';
    const result = compareTexts(current, proposed);
    expect(marked(result.current)).toBe(current.replace('30', '[30]'));
    expect(marked(result.proposed)).toBe(proposed.replace('40', '[40]'));
  });

  it('marks everything when a text is new or deleted', () => {
    expect(marked(compareTexts('', 'New article').proposed)).toBe('[New article]');
    expect(marked(compareTexts('Old article', '').current)).toBe('[Old article]');
  });
});
