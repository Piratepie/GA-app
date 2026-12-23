import type { LiveMessageDto } from '@ga-app/shared';

export type MessageOrder = 'newest' | 'upvotes';

/** Messages that were dealt with go to the end; the rest follows the chosen order. */
export function sortMessages(
  messages: readonly LiveMessageDto[],
  order: MessageOrder,
): LiveMessageDto[] {
  return [...messages].sort(
    (a, b) =>
      Number(a.completedAt !== null) - Number(b.completedAt !== null) ||
      (order === 'upvotes' ? b.numOfUpvotes - a.numOfUpvotes : 0) ||
      Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}
