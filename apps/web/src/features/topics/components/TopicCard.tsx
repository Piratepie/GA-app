import { type TopicDto, TopicType } from '@ga-app/shared';
import { Eye, EyeOff, Maximize } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { FollowButton } from '@/components/notifications/FollowButton';
import { Button, buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { CategoryLabel } from './CategoryLabel';
import { TopicAbout, TopicLinks } from './TopicAbout';
import { TopicAdminActions } from './TopicAdminActions';
import { TopicStatusBadge } from './TopicStatusBadge';
import { useNextMoment } from './useNextMoment';

/** The top of a topic: its name, category and state, and the details for who opens them. */
export function TopicCard({
  topic,
  pageTitle,
  children,
}: {
  topic: TopicDto;
  /** The title of the page around it. Without one, the name of the topic is the title. */
  pageTitle?: string | undefined;
  /** What the page around it adds to the details. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { can } = useAuth();
  const nextMoment = useNextMoment();
  // On a phone the messages matter more than the text.
  const [isOpen, setIsOpen] = useState(
    () => window.matchMedia?.('(min-width: 64rem)').matches ?? true,
  );
  const Heading = pageTitle === undefined ? 'h1' : 'h2';
  const time = (iso: string) => formatDateTime(iso, config.timezone);
  const facts = [
    topic.shouldBeLiveAt && t('topics.live.plannedFor', { time: time(topic.shouldBeLiveAt) }),
    nextMoment(topic),
    topic.isClosed &&
      !topic.willOpenAt &&
      topic.acceptAnswersUntil &&
      t('topics.answersUntil', { time: time(topic.acceptAnswersUntil) }),
  ].filter(Boolean);
  return (
    <div>
      {pageTitle === undefined && (
        <p className="text-sm font-semibold wrap-anywhere text-muted-foreground">
          {topic.event.name}
        </p>
      )}
      {topic.name.trim() !== pageTitle?.trim() && (
        <Heading className="mt-1.5 text-xl leading-tight font-semibold wrap-anywhere sm:text-2xl">
          {topic.name}
        </Heading>
      )}
      <p className="mt-2 flex flex-wrap items-center gap-1.5">
        <CategoryLabel category={topic.category} />
        <TopicStatusBadge topic={topic} />
      </p>
      {facts.length > 0 && (
        <p className="mt-2 text-sm text-muted-foreground">{facts.join(' · ')}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!topic.isDraft && pageTitle === undefined && <FollowButton type="topic" id={topic.id} />}
        <Button variant="ghost" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {t('common.details')}
          {isOpen ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </Button>
        {topic.type === TopicType.LIVE && (
          <Link
            to={`/topics/${topic.id}/live/projector`}
            title={t('topics.live.fullScreen')}
            aria-label={t('topics.live.fullScreen')}
            className={buttonVariants({
              variant: 'ghost',
              size: 'icon',
              className: 'max-lg:hidden',
            })}
          >
            <Maximize className="size-4" aria-hidden="true" />
          </Link>
        )}
        {can('topics.manage') && <TopicAdminActions topic={topic} />}
      </div>
      {isOpen && (
        <div className="mt-4 space-y-5 empty:hidden">
          {children}
          <TopicAbout topic={topic} />
          <TopicLinks topic={topic} />
        </div>
      )}
    </div>
  );
}
