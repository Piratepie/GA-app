import type { OpportunityDto } from '@ga-app/shared';

export interface OpportunityFilter {
  search: string;
  archivedFromYear: string;
  page: string;
}

export type OpportunityAction = 'open' | 'close' | 'archive' | 'unarchive' | 'duplicate';

export interface ApplicationReview {
  decision: 'approve' | 'reject';
  reviewMessage: string;
}

const MINUTE_MS = 60_000;

/** At least every minute, because the clock of this device can be behind. */
export function untilOpening(opportunity: OpportunityDto | undefined): number | false {
  if (!opportunity?.willOpenAt) return false;
  const remaining = Date.parse(opportunity.willOpenAt) - Date.now();
  return Math.min(Math.max(remaining, 5_000), MINUTE_MS);
}
