import type { AgendaItemDto } from '@ga-app/shared';
import { ProposalPanel } from '@/features/proposals';
import type { ItemMatter } from './domain/matter';
import { ContextText } from './ItemContext';

/** What there is to read about an item: the explanation and the proposal. */
export function AboutItem({ item, matter }: { item: AgendaItemDto; matter: ItemMatter }) {
  return (
    <div className="settle-in space-y-6 empty:hidden">
      {item.description && <p className="break-words whitespace-pre-wrap">{item.description}</p>}
      {item.hasContext && <ContextText itemId={item.id} />}
      {matter.proposalId && <ProposalPanel proposalId={matter.proposalId} />}
    </div>
  );
}
