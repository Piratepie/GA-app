import { DraftType, type PostDto, PostKind, type TopicDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { MovingList } from '@/components/ui/moving-list';
import { Select } from '@/components/ui/select';
import { useDebounced } from '@/lib/useDebounced';
import { type ListKind, POST_ORDERS, type PostOrder, sortPosts } from '../domain/posts';
import { useDrafts, useFoundQuestions } from '../queries';
import { PostCard } from './PostCard';

/** Up to this many are on the screen at once, so nobody has to search. */
const FITS_ON_SCREEN = 3;

/** One list of a topic. Above it, people choose what they see of it. */
export function PostList({
  topic,
  kind,
  posts,
  counts,
  linkedId,
  isInNow,
}: {
  topic: TopicDto;
  kind: ListKind;
  posts: PostDto[];
  /** How many questions each person asked. */
  counts: ReadonlyMap<string, number>;
  linkedId: string | null;
  isInNow: boolean;
}) {
  const { t } = useTranslation();
  const [order, setOrder] = useState<PostOrder>('upvotes');
  const [showsCompleted, setShowsCompleted] = useState(topic.archivedAt !== null);
  const isQuestion = kind === PostKind.QUESTION;
  const [search, setSearch] = useState('');
  const words = useDebounced(search.trim());
  const found = useFoundQuestions(topic.id, words);
  const drafts = useDrafts(topic.id);
  const isLinked = ({ id, answers }: PostDto) =>
    linkedId !== null && (id === linkedId || answers.some((answer) => answer.id === linkedId));
  const shown = sortPosts(posts, order).filter(
    (post) =>
      (showsCompleted || post.completedAt === null || isLinked(post)) &&
      (!words || !found.data || found.data.has(post.id)),
  );
  return (
    <div>
      {posts.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-b border-border pb-2 text-sm">
          {isQuestion && posts.length > FITS_ON_SCREEN && (
            <Input
              type="search"
              aria-label={t('topics.questions.search')}
              placeholder={t('topics.questions.search')}
              className="me-auto w-auto min-w-40 flex-1"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 sm:pointer-fine:min-h-9">
            {t('topics.live.showCompleted')}
            <input
              type="checkbox"
              checked={showsCompleted}
              onChange={(event) => setShowsCompleted(event.target.checked)}
            />
          </label>
          <Select
            aria-label={t('topics.filters.sort')}
            className="w-auto max-w-full"
            value={order}
            onChange={(event) =>
              setOrder(POST_ORDERS.find((id) => id === event.target.value) ?? 'upvotes')
            }
          >
            {POST_ORDERS.map((id) => (
              <option key={id} value={id}>
                {t(`topics.questions.sort.${id}`)}
              </option>
            ))}
          </Select>
          <b className="min-w-4 text-end tabular-nums">{shown.length}</b>
        </div>
      )}
      {shown.length === 0 && (
        <p className="py-4 text-muted-foreground">
          {t(words && posts.length > 0 ? 'common.noResults' : `topics.live.empty.${kind}`)}
        </p>
      )}
      <MovingList className="divide-y divide-border empty:hidden">
        {shown.map((post) => (
          <li key={post.id} data-row={post.id}>
            <PostCard
              topic={topic}
              post={post}
              numOfQuestions={isQuestion ? counts.get(post.author?.id ?? '') : undefined}
              linkedId={linkedId}
              answerDraft={drafts.data?.drafts.find(
                (draft) => draft.type === DraftType.ANSWER && draft.refId === post.id,
              )}
              isInNow={isInNow}
            />
          </li>
        ))}
      </MovingList>
    </div>
  );
}
