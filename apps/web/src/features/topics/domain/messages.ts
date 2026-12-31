import {
  type LiveMessageDto,
  type LiveMessageEventDto,
  LiveMessageType,
  type TopicDto,
} from '@ga-app/shared';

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

/** Adds a message, or replaces it while keeping what only concerns the current user. */
export function upsertMessage(
  messages: readonly LiveMessageDto[],
  message: LiveMessageEventDto & Partial<LiveMessageDto>,
): LiveMessageDto[] {
  const existing = messages.find((item) => item.id === message.id);
  const merged: LiveMessageDto = {
    isOwn: false,
    hasUpvoted: false,
    hasReported: false,
    ...existing,
    ...message,
  };
  return existing
    ? messages.map((item) => (item === existing ? merged : item))
    : [merged, ...messages];
}

/** Which buttons a message has for somebody. The server decides again what is really allowed. */
export function messageRights(
  topic: Pick<TopicDto, 'canReact' | 'archivedAt'>,
  message: Pick<LiveMessageDto, 'type' | 'completedAt' | 'isOwn'>,
  user: { isModerator: boolean; isBanned: boolean },
) {
  const { isModerator } = user;
  const isQuestion = message.type === LiveMessageType.QUESTION;
  const isCompleted = message.completedAt !== null;
  const canManage = isModerator || (message.isOwn && !user.isBanned);
  return {
    canComplete: isQuestion && canManage && (!isCompleted || isModerator),
    canReport: isQuestion && !isCompleted && !message.isOwn && topic.canReact,
    canBan: isModerator && !message.isOwn,
    canDelete: canManage && (isModerator || !topic.archivedAt),
  };
}

export function canPostAnonymously(topic: Pick<TopicDto, 'mustBeSigned'>, type: LiveMessageType) {
  return type === LiveMessageType.APPRECIATION || !topic.mustBeSigned;
}

/** The lists that the wall of a topic has. */
export function wallTypes({ appreciations }: Pick<TopicDto, 'appreciations'>): LiveMessageType[] {
  return appreciations ? ['QUESTION', 'APPRECIATION'] : ['QUESTION'];
}
