/** What somebody typed in a form, while the saved values below it can still change. */
export interface LiveEdits<T extends object> {
  typed: Partial<T>;
  /** What those fields said when this person began to change them. */
  old: Partial<T>;
}

export const noEdits = { typed: {}, old: {} };

const keysOf = <T extends object>(value: Partial<T>) => Object.keys(value) as (keyof T)[];

export function withEdit<T extends object>(
  { typed, old }: LiveEdits<T>,
  saved: T,
  patch: Partial<T>,
): LiveEdits<T> {
  const before: Partial<T> = {};
  for (const key of keysOf(patch)) before[key] = saved[key];
  return { typed: { ...typed, ...patch }, old: { ...before, ...old } };
}

/** Somebody else gave a field that this person is changing another value. */
export const isOverwriting = <T extends object>({ typed, old }: LiveEdits<T>, saved: T): boolean =>
  keysOf(old).some((key) => saved[key] !== old[key] && saved[key] !== typed[key]);
