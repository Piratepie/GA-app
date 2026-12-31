import {
  FORMER_MEMBER_ID,
  type PostDto,
  type PostEventDto,
  PostKind,
  type TopicDto,
} from '@ga-app/shared';

export const POST_ORDERS = ['upvotes', 'newest', 'oldest', 'activity'] as const;
export type PostOrder = (typeof POST_ORDERS)[number];

/** The lists that a topic has. */
export type ListKind = Exclude<PostKind, 'ANSWER'>;
export function listKinds({ appreciations }: Pick<TopicDto, 'appreciations'>): ListKind[] {
  return appreciations ? ['QUESTION', 'APPRECIATION'] : ['QUESTION'];
}

const lastActivity = ({ updatedAt, answers }: PostDto) =>
  Math.max(...[updatedAt, ...answers.map((answer) => answer.createdAt)].map(Date.parse));

const COMPARE: Record<PostOrder, (a: PostDto, b: PostDto) => number> = {
  upvotes: (a, b) => b.numOfReactions - a.numOfReactions,
  newest: () => 0,
  oldest: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  activity: (a, b) => lastActivity(b) - lastActivity(a),
};

/**
 * The question that is discussed now comes first, then those about the procedure, and what was dealt
 * with goes to the end. The rest follows the chosen order, and else the newest is first.
 */
export function sortPosts(posts: readonly PostDto[], order: PostOrder): PostDto[] {
  return [...posts].sort(
    (a, b) =>
      Number(b.isDiscussed) - Number(a.isDiscussed) ||
      Number(a.completedAt !== null) - Number(b.completedAt !== null) ||
      Number(b.isProcedural) - Number(a.isProcedural) ||
      COMPARE[order](a, b) ||
      Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}

/** As every screen gets it, or with what only concerns the current user. */
export type SavedPost = PostEventDto & Partial<Pick<PostDto, 'isOwn' | 'hasReacted'>>;

/** Keeps what the screen already knew about the current user. */
const forViewer = <T extends object>(
  saved: T,
  known: { isOwn: boolean; hasReacted: boolean } | undefined,
) => ({
  isOwn: known?.isOwn ?? false,
  hasReacted: known?.hasReacted ?? false,
  ...saved,
});

/** Adds a post or replaces it. An answer goes to its question. */
export function withPost(posts: readonly PostDto[], saved: SavedPost): PostDto[] {
  if (saved.parentId) {
    return posts.map((post) => {
      if (post.id !== saved.parentId) return post;
      const {
        answers: _none,
        isProcedural: _only,
        isDiscussed: _no,
        completedAt: _never,
        sameAs: _of,
        ...rest
      } = saved;
      const known = post.answers.find(({ id }) => id === saved.id);
      const answer = forViewer(rest, known);
      return {
        ...post,
        answers: known
          ? post.answers.map((item) => (item === known ? answer : item))
          : [...post.answers, answer],
      };
    });
  }
  const known = posts.find(({ id }) => id === saved.id);
  const post: PostDto = {
    ...forViewer(saved, known),
    answers: saved.answers.map((answer) =>
      forViewer(
        answer,
        known?.answers.find(({ id }) => id === answer.id),
      ),
    ),
  };
  return known ? posts.map((item) => (item === known ? post : item)) : [post, ...posts];
}

/** Without a question, an appreciation or an answer that was deleted. */
export function withoutPost(posts: readonly PostDto[], id: string): PostDto[] {
  return posts
    .filter((post) => post.id !== id)
    .map((post) =>
      post.answers.some((answer) => answer.id === id)
        ? { ...post, answers: post.answers.filter((answer) => answer.id !== id) }
        : post,
    );
}

interface Viewer {
  isManager: boolean;
  isReviewer: boolean;
  isBanned: boolean;
}

/** Which buttons a post has for somebody. The server decides again what is really allowed. */
export function postRights(
  topic: Pick<TopicDto, 'archivedAt' | 'isClosed' | 'canAnswer'>,
  post: Pick<PostDto, 'kind' | 'completedAt' | 'isOwn' | 'sameAs' | 'answers'>,
  user: Viewer,
) {
  const { isManager } = user;
  const isReviewer = user.isReviewer && !topic.archivedAt;
  const isQuestion = post.kind === PostKind.QUESTION;
  const isCompleted = post.completedAt !== null;
  const isAnswered = post.answers.length > 0;
  const isMine = post.isOwn && !user.isBanned;
  return {
    canAnswer: isQuestion && topic.canAnswer,
    canEdit: isQuestion && !isCompleted && !isAnswered && !topic.isClosed && (isManager || isMine),
    canComplete: !topic.archivedAt && (isManager || (isMine && !isCompleted)),
    canDiscuss: isQuestion && isManager && !isCompleted && !topic.archivedAt,
    canMarkDuplicate: isQuestion && isReviewer && !isCompleted,
    canUnmarkDuplicate: isReviewer && post.sameAs !== null,
    canBan: isManager && !post.isOwn,
    canDelete: isManager || (isMine && !isAnswered && !topic.archivedAt),
  };
}

/** The same for an answer. */
export function answerRights(
  topic: Pick<TopicDto, 'archivedAt' | 'canAnswer'>,
  answer: { isOwn: boolean },
  { isManager }: Viewer,
) {
  const canChange = (answer.isOwn && topic.canAnswer) || (isManager && !topic.archivedAt);
  return { canChange, canBan: isManager && !answer.isOwn };
}

/** A question always has a name. An appreciation can go without one if the topic allows it. */
export function canPostAnonymously(topic: Pick<TopicDto, 'mustBeSigned'>, kind: ListKind) {
  return kind === PostKind.APPRECIATION && !topic.mustBeSigned;
}

/** How many questions each person asked, by the id of that person. */
export function questionCounts(
  posts: readonly Pick<PostDto, 'kind' | 'author'>[],
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const { kind, author } of posts) {
    if (kind !== PostKind.QUESTION || !author || author.id === FORMER_MEMBER_ID) continue;
    counts.set(author.id, (counts.get(author.id) ?? 0) + 1);
  }
  return counts;
}

/** Which question of its author this is: 2 for the second one that this person asked. */
export function questionNumber(
  posts: readonly Pick<PostDto, 'kind' | 'author' | 'createdAt'>[],
  { author, createdAt }: Pick<PostDto, 'author' | 'createdAt'>,
): number {
  return posts.filter(
    (other) =>
      other.kind === PostKind.QUESTION &&
      other.author?.id === author?.id &&
      Date.parse(other.createdAt) <= Date.parse(createdAt),
  ).length;
}

const wordsOf = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

/** The questions that this one could be a double of: those that share most words come first. */
export function possibleOriginals(post: PostDto, posts: readonly PostDto[]): PostDto[] {
  const words = wordsOf(`${post.summary} ${post.text}`);
  const shared = (other: PostDto) =>
    [...wordsOf(`${other.summary} ${other.text}`)].filter((word) => words.has(word)).length;
  return posts
    .filter(({ id, kind, sameAs }) => kind === PostKind.QUESTION && id !== post.id && !sameAs)
    .map((other) => ({ other, score: shared(other) }))
    .sort((a, b) => b.score - a.score || b.other.numOfReactions - a.other.numOfReactions)
    .map(({ other }) => other);
}
