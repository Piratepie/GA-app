import { describe, expect, it } from 'vitest';
import { changesBetween } from '../../src/core/activity/diff.js';

describe('changesBetween', () => {
  it('names single values, settings inside settings, and what was added to or taken off a list', () => {
    expect(
      changesBetween(
        { name: 'A', isOpen: true, rules: { days: 30, strict: true }, members: ['ann', 'bob'] },
        { name: 'B', isOpen: true, rules: { days: 40, strict: true }, members: ['bob', 'cas'] },
      ),
    ).toEqual([
      { field: 'name', from: 'A', to: 'B' },
      { field: 'rules.days', from: 30, to: 40 },
      { field: 'members', added: ['cas'], removed: ['ann'] },
    ]);
  });

  it('shows a new order of a list as a change without anything added or removed', () => {
    expect(changesBetween({ items: ['a', 'b'] }, { items: ['b', 'a'] })).toEqual([
      { field: 'items', added: [], removed: [] },
    ]);
  });

  it('leaves out fields that are empty before and after', () => {
    expect(changesBetween(null, { name: 'A', note: '', isOpen: false, at: null })).toEqual([
      { field: 'name', from: null, to: 'A' },
    ]);
  });

  it('shows the part of a long text that changed, without formatting', () => {
    const start = 'word '.repeat(500);
    const [change] = changesBetween(
      { text: `<p>${start}<b>old</b></p>` },
      { text: `<p>${start}<b>new</b></p>` },
    );
    expect(change?.from).toMatch(/^….*old$/);
    expect(change?.to).toMatch(/^….*new$/);
    expect(String(change?.to).length).toBeLessThan(310);
  });

  it('never cuts an emoji in half, because the database refuses that', () => {
    const [change] = changesBetween(null, { text: `${'a'.repeat(299)}😀 and more` });
    expect(String(change?.to).isWellFormed()).toBe(true);
  });
});
