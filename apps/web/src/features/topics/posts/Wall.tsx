import { PostKind, type TopicDto } from '@ga-app/shared';
import { Heart, Mic } from 'lucide-react';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { useLinkedElement } from '@/lib/useLinkedElement';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { type ListKind, listKinds, questionCounts } from '../domain/posts';
import { usePosts, useTopicUpdates } from '../queries';
import { PostList } from './PostList';
import { WriteButton } from './WriteButton';

/**
 * What people ask, answer and appreciate in a topic. It follows by itself. The two lists are next to
 * each other and equally wide; where they do not fit, such as on a phone, they are tabs.
 */
export function Wall({ topic, isInNow }: { topic: TopicDto; isInNow: boolean }) {
  const { t } = useTranslation();
  useTopicUpdates(topic.id);
  const { data, error } = usePosts(topic.id);
  const linkedId = useLinkedElement('post', data !== undefined);
  const [chosen, setChosen] = useState<ListKind>();
  const fitsBoth = useMediaQuery('(min-width: 64rem)');
  if (!data) return <NotLoaded error={error} className="h-40" />;

  const { posts } = data;
  const linked = posts.find(
    ({ id, answers }) => id === linkedId || answers.some((answer) => answer.id === linkedId),
  );
  const counts = questionCounts(posts);
  const lists = listKinds(topic).map((kind) => ({
    kind,
    title: t(`topics.live.lists.${kind}`),
    Icon: kind === PostKind.QUESTION ? Mic : Heart,
    ask: (
      <>
        <WriteButton topic={topic} kind={kind} />
        {kind === PostKind.QUESTION && <WriteButton topic={topic} kind={kind} isProcedural />}
      </>
    ),
    list: (
      <PostList
        topic={topic}
        kind={kind}
        posts={posts.filter((post) => post.kind === kind)}
        counts={counts}
        linkedId={linkedId}
        isInNow={isInNow}
      />
    ),
  }));
  const isTabbed = !fitsBoth && lists.length > 1;
  return (
    <div className="space-y-6">
      {linkedId && !linked && <Alert variant="warning">{t('topics.link.messageGone')}</Alert>}
      {/* That a topic is closed, or when it opens, stands below its name. */}
      {!topic.canPost && !topic.isClosed && !topic.willOpenAt && !topic.archivedAt && (
        <p className="text-muted-foreground">{t('topics.live.notAllowed')}</p>
      )}
      {!isTabbed && (
        <div className="flex flex-wrap gap-3 empty:hidden">
          {lists.map(({ kind, ask }) => (
            <Fragment key={kind}>{ask}</Fragment>
          ))}
        </div>
      )}
      {!isTabbed ? (
        <div className={cn(lists.length > 1 && 'grid grid-cols-2 items-start gap-x-12')}>
          {lists.map(({ kind, title, Icon, list }) => (
            <section key={kind} className="min-w-0 space-y-1">
              <h2 className="flex items-center justify-between gap-3 text-xl font-semibold">
                {title}
                <Icon className="size-6" aria-hidden="true" />
              </h2>
              {list}
            </section>
          ))}
        </div>
      ) : (
        <Tabs
          value={lists.find(({ kind }) => kind === (chosen ?? linked?.kind))?.kind ?? 'QUESTION'}
          onValueChange={(value) => setChosen(lists.find(({ kind }) => kind === value)?.kind)}
        >
          <TabsList>
            {lists.map(({ kind, title }) => (
              <TabsTrigger key={kind} value={kind} className="flex-1 text-base">
                {title}
              </TabsTrigger>
            ))}
          </TabsList>
          {lists.map(({ kind, title, ask, list }) => (
            // Mounted all the time, so that switching keeps what people chose above the list.
            <TabsContent key={kind} value={kind} keepMounted className="space-y-3">
              <h2 className="sr-only">{title}</h2>
              <div className="flex flex-wrap gap-3 empty:hidden">{ask}</div>
              {list}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
