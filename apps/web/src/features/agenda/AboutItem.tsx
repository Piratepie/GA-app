import type { AgendaItemDto } from '@ga-app/shared';
import { ProposalPanel } from '@/features/proposals';
import { ItemDescription } from './ItemContext';

/** What there is to read about an item: the explanation and the proposal. */
export function AboutItem({
  item,
  proposalId,
}: {
  item: AgendaItemDto;
  proposalId: string | null;
}) {
  return (
    <div className="settle-in space-y-6 empty:hidden">
      <ItemDescription item={item} />
      {proposalId && <ProposalPanel proposalId={proposalId} />}
    </div>
  );
}
