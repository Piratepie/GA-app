import {
  type AgendaChangeItem,
  type AgendaItemDto,
  type PublishedAgendaItem,
  PublishedAgendaItemSchema,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { toLink } from '../../core/db/links.js';
import type { CurrentUser } from '../../core/permissions/index.js';
import type { AgendaItemRow } from './repository.js';

/** What an item points to can be something that members may not know about yet. */
export const ItemForMembersSchema = PublishedAgendaItemSchema.omit({
  proposalId: true,
  topicId: true,
  votingSessionId: true,
});

export const toChangeItem = ({
  id,
  title,
  startsAt,
  minutes,
}: PublishedAgendaItem): AgendaChangeItem => ({
  id,
  title,
  startsAt,
  minutes,
});

function toProposalLink(
  proposal: AgendaItemRow['proposal'],
  actor: CurrentUser,
): AgendaItemDto['proposal'] {
  if (!proposal) return null;
  const isVisible = proposal.status === 'PUBLISHED' || actor.permissions.has('proposals.manage');
  return { id: proposal.id, name: isVisible ? proposal.title : null };
}

export function toItemDto(item: AgendaItemRow, actor: CurrentUser, now: Date): AgendaItemDto {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    hasContext: item.context !== '',
    startsAt: iso(item.startsAt),
    minutes: item.minutes,
    startedAt: iso(item.startedAt),
    doneAt: iso(item.doneAt),
    isDone: item.doneAt !== null,
    proposal: toProposalLink(item.proposal, actor),
    topic: toLink(item.topic, actor.permissions.has('topics.manage'), now),
    votingSession: toLink(item.votingSession, actor.permissions.has('voting.view'), now),
  };
}
