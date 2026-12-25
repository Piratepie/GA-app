import { badRequest } from './errors.js';

interface Planned {
  willOpenAt: Date | null;
}

/**
 * Fields for a topic or opportunity whose planned opening changed. Until that moment
 * `isEntityClosed` calls it closed, so `closedAt` has to be empty for it to open by itself.
 */
export function planOpening(
  willOpenAt: Date | null | undefined,
  current: Planned | null,
  { opensByHand, now = new Date() }: { opensByHand: boolean; now?: Date },
): { willOpenAt?: Date | null; closedAt?: Date | null } {
  if (willOpenAt === undefined) return {};
  if (willOpenAt && willOpenAt > now) return { willOpenAt, closedAt: null };
  // An old moment comes from a form that was open while the planned opening passed.
  const wasPlanned = Boolean(current?.willOpenAt && current.willOpenAt > now);
  return { willOpenAt: null, ...(wasPlanned && opensByHand ? { closedAt: now } : {}) };
}

/** Both moments as they will be after the change. */
export function assertOpensBeforeClosing(willOpenAt: Date | null, willCloseAt: Date | null): void {
  if (willOpenAt && willCloseAt && willOpenAt >= willCloseAt) {
    throw badRequest('OPENS_AFTER_CLOSING', 'The closing time must be later than the opening time');
  }
}
