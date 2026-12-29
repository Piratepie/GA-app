import { expect, it } from 'vitest';
import translation from './translation.json';

const files = import.meta.glob('/src/**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const textAt = (key: string) =>
  key
    .split('.')
    .reduce<unknown>((part, name) => (part as Record<string, unknown>)?.[name], translation);

// Without its text, the app shows the key itself, and no other check sees that.
it('has a text for every key that the code names', () => {
  const keys = Object.values(files).flatMap((code) =>
    [...code.matchAll(/\bt\(\s*'([\w.]+)'/g)].map(([, key = '']) => key),
  );
  expect(keys.length).toBeGreaterThan(1000);
  // A text with a number has one for 1 and one for all others.
  const missing = keys.filter((key) => !textAt(key) && !textAt(`${key}_other`));
  expect([...new Set(missing)]).toEqual([]);
});
