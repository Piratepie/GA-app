import { useState } from 'react';

/** The values of a form while somebody edits them. `change` replaces only the ones it is given. */
export function useDraft<T extends object>(
  initial: T | (() => T),
): [draft: T, change: (patch: Partial<T>) => void] {
  const [draft, setDraft] = useState(initial);
  return [draft, (patch) => setDraft((old) => ({ ...old, ...patch }))];
}
