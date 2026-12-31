import type { AgendaItemDto } from '@ga-app/shared';

export interface ItemMatter {
  proposalId: string | null;
  topicId: string | null;
  /** Whether there is anything to read about the item. */
  hasAny: boolean;
}

/** What Now can show about an item. A link has no name when the reader may not see it. */
export function itemMatter(
  item: Pick<AgendaItemDto, 'description' | 'hasContext' | 'proposal' | 'topic'>,
  hidden: { proposals: boolean; topics: boolean },
): ItemMatter {
  const proposalId = !hidden.proposals && item.proposal?.name ? item.proposal.id : null;
  const topicId = !hidden.topics && item.topic?.name ? item.topic.id : null;
  return {
    proposalId,
    topicId,
    hasAny: Boolean(item.description || item.hasContext || proposalId || topicId),
  };
}
