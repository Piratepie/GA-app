import { dayIn, daysBefore, type ProposalDto, type SubmitProposalPayload } from '@ga-app/shared';
import type { ApiClient } from './api-client.js';
import { expectOk } from './expect-ok.js';

export const PROPOSAL = {
  title: 'More days for documents',
  rationale: 'Sections need time to read',
  currentText: 'Documents are sent 30 days before.',
  proposedText: 'Documents are sent 40 days before.',
};

/** The default of the app. It decides there which day it is, and so whether a deadline is over. */
const APP_TIME_ZONE = 'Europe/Brussels';

/** The day `days` from now in the time zone of the app, as YYYY-MM-DD. */
export function dayFromNow(days: number): string {
  return daysBefore(dayIn(APP_TIME_ZONE, new Date()), -days);
}

export function submitProposal(
  client: ApiClient,
  input: Partial<SubmitProposalPayload> & { eventId: string },
): Promise<ProposalDto> {
  return expectOk(client<ProposalDto>('POST', '/proposals', { ...PROPOSAL, ...input }));
}

export function publishProposal(
  admin: ApiClient,
  { id, updatedAt }: Pick<ProposalDto, 'id' | 'updatedAt'>,
): Promise<ProposalDto> {
  return expectOk(
    admin<ProposalDto>('POST', `/proposals/${id}/review`, { decision: 'PUBLISH', updatedAt }),
  );
}
