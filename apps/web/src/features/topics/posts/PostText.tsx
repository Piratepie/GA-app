import { formatUserOrigin, type PostDto } from '@ga-app/shared';
import { CheckCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoment } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/**
 * Who wrote it with the votes beside it, and below that the words. The same for a question, an
 * answer and an appreciation, and on the projector. Every row has the same size: only the window on
 * the full screen shows a question large.
 */
export function PostText({
  post,
  numOfQuestions,
  showsDate = false,
  votes,
  actions,
  children,
}: {
  post: Pick<PostDto, 'author' | 'summary' | 'text' | 'createdAt'> &
    Partial<Pick<PostDto, 'isOwn' | 'isDiscussed' | 'isProcedural' | 'completedAt'>>;
  /** How many questions the author asked here. */
  numOfQuestions?: number | undefined;
  /** When it was written. The projector leaves it out. */
  showsDate?: boolean;
  votes: ReactNode;
  actions?: ReactNode;
  /** Below the text. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const origin = post.author && formatUserOrigin(post.author, config.usersOriginDisplay);
  const isCompleted = Boolean(post.completedAt);
  // Only a question has a title that people can jump to.
  const Words = post.summary ? 'h3' : 'p';
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3">
        <p
          className={cn(
            'min-w-0 flex-1 basis-40 wrap-anywhere',
            isCompleted && 'text-muted-foreground',
          )}
        >
          {isCompleted && (
            <span className="me-2 inline-flex items-center gap-1 font-semibold">
              <CheckCheck className="size-4" aria-hidden="true" />
              <span className="sr-only">{t('topics.live.completed')}</span>
            </span>
          )}
          {post.author ? (
            <>
              <b className={cn(!isCompleted && 'text-esn-orange-text')}>{post.author.name}</b>
              {origin && ` - ${origin}`}
            </>
          ) : (
            <i>{t('topics.live.anonymousAuthor')}</i>
          )}
          {post.isOwn && ` (${t('topics.you')})`}
          {numOfQuestions !== undefined && (
            <span className="text-sm text-muted-foreground">
              {' · '}
              <span className="whitespace-nowrap">
                {t('topics.questionCount', { count: numOfQuestions })}
              </span>
            </span>
          )}
          {showsDate && (
            <span className="text-sm text-muted-foreground">
              {' · '}
              <time
                className="whitespace-nowrap"
                dateTime={post.createdAt}
                title={formatDateTime(post.createdAt, config.timezone)}
              >
                {formatMoment(post.createdAt, config.timezone)}
              </time>
            </span>
          )}
          {post.isProcedural && (
            <>
              {' '}
              <Badge variant="warning" className="ms-1.5">
                {t('topics.procedural.label')}
              </Badge>
            </>
          )}
          {post.isDiscussed && (
            <>
              {' '}
              <Badge variant="default" isLive className="ms-1.5">
                {t('topics.live.now')}
              </Badge>
            </>
          )}
        </p>
        <div className="ms-auto flex flex-wrap items-center justify-end gap-x-1">
          {votes}
          {actions}
        </div>
      </div>
      <Words
        className={cn(
          'leading-snug text-pretty wrap-anywhere whitespace-pre-wrap',
          isCompleted && 'text-muted-foreground',
        )}
      >
        {post.summary ?? post.text}
      </Words>
      {post.summary && post.text && (
        <p className="text-sm wrap-anywhere whitespace-pre-wrap text-muted-foreground">
          {post.text}
        </p>
      )}
      {children}
    </>
  );
}
