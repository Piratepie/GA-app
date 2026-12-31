import type { Permission } from '@ga-app/shared';

/** Whoever chairs the meeting or runs its votes. */
export const PICK_PERMISSIONS = [
  'agenda.manage',
  'voting.manage',
] as const satisfies readonly Permission[];
