import type { ListChange } from '@ga-app/shared';

export const NO_CHANGE: ListChange = { add: [], remove: [] };

/** The saved list with what somebody changed but did not save yet. */
export function withChange(saved: readonly string[], { add, remove }: ListChange): string[] {
  return [
    ...saved.filter((name) => !remove.includes(name)),
    ...add.filter((name) => !saved.includes(name)),
  ];
}

/** What somebody added and removed, so that names from another administrator are left alone. */
export function changeOf(saved: readonly string[], edited: readonly string[]): ListChange {
  return {
    add: edited.filter((name) => !saved.includes(name)),
    remove: saved.filter((name) => !edited.includes(name)),
  };
}
