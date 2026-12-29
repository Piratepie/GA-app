import { formatUserOrigin, type UserSummaryDto } from '@ga-app/shared';
import { UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoment } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';

/**
 * Something that somebody wrote: a live message, a question or an answer. A question leads with
 * its title. An answer has none, so who gives it comes first. Of what people can do only the vote
 * is always in sight; the rest is in the menu, so that the words stay the main thing.
 */
export function Post({
  id,
  label,
  isLinked = false,
  reaction,
  title,
  text,
  form,
  author,
  date,
  actions,
  menu,
  children,
}: {
  /** For links that point at it. */
  id?: string;
  /** For a post without a title. */
  label?: string;
  isLinked?: boolean;
  reaction: ReactNode;
  title?: ReactNode;
  text: string;
  /** Takes the place of the text while somebody edits it. */
  form?: ReactNode;
  /** `null` for somebody who does not want to be named. */
  author: UserSummaryDto | null;
  date: string;
  actions?: ReactNode;
  menu?: ReactNode;
  /** What belongs to it, such as the answers. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const origin = author && formatUserOrigin(author, config.usersOriginDisplay);
  const byline = (
    <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
      <p className="min-w-0 wrap-anywhere">
        <span className={title ? undefined : 'font-semibold text-foreground'}>
          {author?.name ?? t('topics.live.anonymousAuthor')}
        </span>
        {origin && `, ${origin}`} ·{' '}
        <time dateTime={date} title={formatDateTime(date, config.timezone)}>
          {formatMoment(date, config.timezone)}
        </time>
      </p>
      {actions}
    </div>
  );
  return (
    <article
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-label={label}
      className={cn(
        'flex scroll-mt-24 flex-wrap items-start gap-x-3 gap-y-1 py-3',
        isLinked && 'rounded-control px-3 bg-accent-surface ring-2 ring-primary',
      )}
    >
      {author ? (
        <Avatar name={author.name} className="mt-0.5" />
      ) : (
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-workspace text-muted-foreground"
        >
          <UserRound className="size-4" />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-0.5">
        {form || (
          <>
            {title && (
              <h3 className={cn('text-base leading-snug font-semibold break-words')}>{title}</h3>
            )}
            {!title && byline}
            {text && <p className="break-words whitespace-pre-wrap">{text}</p>}
          </>
        )}
        {(title || form) && byline}
      </div>
      {/* On a phone below the words, which need the whole width. */}
      <div className="flex min-w-0 flex-wrap items-center gap-1 max-sm:basis-full max-sm:ps-[min(3rem,12%)]">
        {reaction}
        {menu}
      </div>
      {children && (
        <div className="min-w-0 basis-full empty:hidden max-sm:ps-[min(1rem,4%)] sm:ps-12">
          {children}
        </div>
      )}
    </article>
  );
}
