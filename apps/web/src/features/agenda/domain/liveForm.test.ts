import { expect, it } from 'vitest';
import { isOverwriting, noEdits, withEdit } from './liveForm';

const saved = { title: 'Budget', minutes: '10' };

it('goes together with a change of another field, and warns about one of the same field', () => {
  const edits = withEdit(withEdit(noEdits, saved, { title: 'Bud' }), saved, { title: 'Money' });
  expect(edits).toEqual({ typed: { title: 'Money' }, old: { title: 'Budget' } });
  expect(isOverwriting(edits, saved)).toBe(false);
  expect(isOverwriting(edits, { ...saved, minutes: '20' })).toBe(false);
  expect(isOverwriting(edits, { ...saved, title: 'Finances' })).toBe(true);
  expect(isOverwriting(edits, { ...saved, title: 'Money' })).toBe(false);
});
