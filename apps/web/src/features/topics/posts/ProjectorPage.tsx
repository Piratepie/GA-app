import { formatUserOrigin, type PostDto, PostKind, type TopicDto } from '@ga-app/shared';
import { Heart, Mic, ThumbsUp } from 'lucide-react';
import { type ReactNode, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';
import { JoinCode } from '@/components/JoinCode';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { MovingList } from '@/components/ui/moving-list';
import { TopicItemClock } from '@/features/agenda';
import { ApiError } from '@/lib/apiError';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { useServerClock } from '@/lib/useServerClock';
import { Subjects } from '../components/Subjects';
import { TopicTimeLeft } from '../components/TopicTimeLeft';
import { type ListKind, questionCounts, questionNumber, sortPosts } from '../domain/posts';
import { usePosts, useTopic, useTopicUpdates } from '../queries';
import { PostText } from './PostText';

/** A topic on the full screen, for the room: the look of the app a little larger, no controls. */
export function ProjectorPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const topic = useTopic(id);
  usePageTitle(topic.data?.name ?? t('nav.topics'));

  if (topic.data) {
    return <Projector topic={topic.data} receivedAt={topic.dataUpdatedAt} />;
  }
  const isMissing = topic.error instanceof ApiError && topic.error.status === 404;
  return (
    <ProjectorFrame eventName={undefined} onClose="/topics">
      <ProjectorMessage>
        {topic.isLoading
          ? t('common.loading')
          : isMissing
            ? t('topics.live.notFound')
            : errorMessage(topic.error)}
      </ProjectorMessage>
    </ProjectorFrame>
  );
}

/** What still has to be answered, with the question that the room deals with now in front of it. */
function Projector({ topic, receivedAt }: { topic: TopicDto; receivedAt: number }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  useTopicUpdates(topic.id);
  const { state } = useLocation();
  const { data } = usePosts(topic.id);
  const all = data?.posts ?? [];
  const counts = questionCounts(all);
  const open = sortPosts(all, 'upvotes').filter(({ completedAt }) => completedAt === null);
  const discussed = open.find(({ isDiscussed }) => isDiscussed);
  // A topic that the assembly is not busy with has no delay, so then this is only a clock.
  const time = (
    <div className="flex flex-wrap items-baseline gap-x-6 text-xl">
      <TopicTimeLeft topic={topic} receivedAt={receivedAt} />
      <TimeOfDay now={topic.now} receivedAt={receivedAt} />
    </div>
  );
  const clock = (
    <Suspense fallback={time}>
      {config.hideAgenda ? (
        time
      ) : (
        <TopicItemClock
          eventId={topic.eventId}
          topicId={topic.id}
          fallback={time}
          className="text-xl"
        />
      )}
    </Suspense>
  );

  return (
    <ProjectorFrame
      eventName={topic.event.name}
      onClose={state?.isFromNow ? '/now' : `/topics/${topic.id}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-1">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold text-balance break-words">{topic.name}</h1>
          {topic.subjects.length > 0 && <Subjects subjects={topic.subjects} />}
        </div>
        {clock}
      </div>
      <div className="grid flex-1 items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_8rem]">
        <div
          className={cn(
            'grid min-w-0 items-start gap-x-12 gap-y-8',
            topic.appreciations && 'lg:grid-cols-2',
          )}
        >
          <List kind={PostKind.QUESTION} posts={open} counts={counts} />
          {topic.appreciations && (
            <List kind={PostKind.APPRECIATION} posts={open} counts={counts} />
          )}
        </div>
        <JoinCode
          path={`/topics/${topic.id}`}
          caption={t('topics.live.scan')}
          className="w-32 text-sm"
        />
      </div>
      {discussed && (
        <Discussed
          key={discussed.id}
          post={discussed}
          number={questionNumber(all, discussed)}
          numOfQuestions={counts.get(discussed.author?.id ?? '')}
          clock={clock}
        />
      )}
    </ProjectorFrame>
  );
}

/** The time in the room, on the clock of the server. */
function TimeOfDay({ now, receivedAt }: { now: string; receivedAt: number }) {
  const { config } = usePublicConfig();
  const time = new Date(useServerClock(now, receivedAt)).toISOString();
  return (
    <time dateTime={time} className="font-semibold tabular-nums" data-testid="time-of-day">
      {formatTime(time, config.timezone)}
    </time>
  );
}

/**
 * The one question the room deals with, large and in front of the list: first who asks it, then the
 * words. It leaves when the chair completes it, or before that when somebody closes it here.
 */
function Discussed({
  post,
  number,
  numOfQuestions,
  clock,
}: {
  post: PostDto;
  /** Which question of this person it is. */
  number: number;
  /** Nothing for who has no account any more. */
  numOfQuestions: number | undefined;
  /** The window covers the one on the page. */
  clock: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [isOpen, setIsOpen] = useState(true);
  const words = useRef<HTMLDivElement>(null);
  const origin = post.author && formatUserOrigin(post.author, config.usersOriginDisplay);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent
        className="projector sm:max-w-6xl"
        // Else the room sees a ring around the button to close it.
        initialFocus={words}
        bodyClassName="space-y-8 sm:px-12 sm:pt-8 sm:pb-12"
        header={
          <div className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-1 pe-12 sm:ps-6">
            <p className="text-xl font-semibold">
              {t(post.isProcedural ? 'topics.procedural.label' : 'topics.live.discussedNow')}
            </p>
            {clock}
          </div>
        }
      >
        <div ref={words} tabIndex={-1} className="space-y-1 outline-none">
          <p className="text-3xl wrap-anywhere lg:text-4xl">
            {post.author ? (
              <>
                <b className="text-esn-orange-text">{post.author.name}</b>
                {origin && ` - ${origin}`}
              </>
            ) : (
              <i>{t('topics.live.anonymousAuthor')}</i>
            )}
          </p>
          {numOfQuestions !== undefined && (
            <p className="text-xl text-muted-foreground">
              {t('topics.live.questionOfPerson', { number, count: numOfQuestions })}
            </p>
          )}
        </div>
        <DialogTitle className="pe-0 text-4xl leading-tight text-pretty wrap-anywhere lg:text-6xl lg:leading-tight">
          {post.summary ?? post.text}
        </DialogTitle>
        {post.summary && post.text && (
          <p className="text-2xl wrap-anywhere whitespace-pre-wrap">{post.text}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The same rows as on the page of the topic, without anything to press. */
function List({
  kind,
  posts,
  counts,
}: {
  kind: ListKind;
  posts: PostDto[];
  counts: ReadonlyMap<string, number>;
}) {
  const { t } = useTranslation();
  const isQuestion = kind === PostKind.QUESTION;
  const ListIcon = isQuestion ? Mic : Heart;
  const VoteIcon = isQuestion ? ThumbsUp : Heart;
  const shown = posts.filter((post) => post.kind === kind);
  return (
    <section className="min-w-0 space-y-2">
      <h2 className="flex items-center gap-3 text-xl font-semibold">
        {t(`topics.live.lists.${kind}`)}
        <span className="font-normal text-muted-foreground tabular-nums">{shown.length}</span>
        <ListIcon className="ms-auto size-6" aria-hidden="true" />
      </h2>
      {shown.length === 0 && (
        <p className="py-4 text-lg text-muted-foreground">{t(`topics.live.empty.${kind}`)}</p>
      )}
      <MovingList className="divide-y divide-border border-t border-border empty:hidden">
        {shown.map((post) => (
          <li key={post.id} data-row={post.id}>
            <article className="space-y-0.5 py-2.5">
              <PostText
                post={post}
                numOfQuestions={isQuestion ? counts.get(post.author?.id ?? '') : undefined}
                votes={
                  <p
                    className={cn(
                      'flex items-center gap-2 font-semibold tabular-nums',
                      isQuestion ? 'text-success' : 'text-esn-pink-text',
                    )}
                  >
                    <VoteIcon className="size-5" aria-hidden="true" />
                    <span>
                      {post.numOfReactions}
                      <span className="sr-only"> {t('topics.live.upvotesLabel')}</span>
                    </span>
                  </p>
                }
              />
            </article>
          </li>
        ))}
      </MovingList>
    </section>
  );
}
