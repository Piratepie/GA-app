import type { ProposalDto, SubmitProposalPayload } from '@ga-app/shared';
import type { ApiClient } from './api-client.js';
import { expectOk } from './expect-ok.js';

export const PROPOSAL = {
  title: 'More days for documents',
  rationale: 'Sections need time to read',
  currentText: 'Documents are sent 30 days before.',
  proposedText: 'Documents are sent 40 days before.',
};

/** The day `days` from now, as YYYY-MM-DD. */
export function dayFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60_000).toISOString().slice(0, 10);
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
