import type { TopicDto } from '@ga-app/shared';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { FollowButton } from '@/components/notifications/FollowButton';
import { Button, buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { CategoryLabel } from './CategoryLabel';
import { Subjects } from './Subjects';
import { TopicAdminActions } from './TopicAdminActions';
import { TopicStatusBadge } from './TopicStatusBadge';
import { useNextMoment } from './useNextMoment';

/** A longer text pushes the questions off a laptop screen. */
const LONG_TEXT = 600;

/** The top of a topic: what it is, about whom, and at the other side what somebody can do. */
export function TopicCard({
  topic,
  isInNow,
  showsDetails,
  onToggleDetails,
}: {
  topic: TopicDto;
  isInNow: boolean;
  showsDetails: boolean;
  onToggleDetails: () => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { can } = useAuth();
  const nextMoment = useNextMoment();
  const canManage = can('topics.manage');
  const time = (iso: string) => formatDateTime(iso, config.timezone);
  const canHideText = topic.content.length > LONG_TEXT;
  const facts = [
    topic.shouldBeLiveAt && t('topics.live.plannedFor', { time: time(topic.shouldBeLiveAt) }),
    nextMoment(topic),
    topic.isClosed &&
      !topic.willOpenAt &&
      topic.acceptAnswersUntil &&
      t('topics.answersUntil', { time: time(topic.acceptAnswersUntil) }),
  ].filter(Boolean);
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
      <div className="min-w-0 flex-1 basis-80 space-y-2">
        <h1 className="text-2xl leading-tight font-semibold text-balance wrap-anywhere sm:text-3xl">
          {topic.name}
        </h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
          <TopicStatusBadge topic={topic} />
          <CategoryLabel category={topic.category} />
          {!isInNow && <span className="wrap-anywhere">{topic.event.name}</span>}
          {facts.map((fact) => (
            <span key={String(fact)} className="font-semibold text-foreground">
              {fact}
            </span>
          ))}
        </div>
        {topic.subjects.length > 0 && <Subjects subjects={topic.subjects} />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!isInNow && !topic.isDraft && <FollowButton type="topic" id={topic.id} />}
        <Button
          variant="ghost"
          className={cn(!canHideText && 'lg:hidden', isInNow && '-ms-3.5')}
          aria-expanded={showsDetails}
          onClick={onToggleDetails}
        >
          {t('common.details')}
          {showsDetails ? (
            <ChevronUp className="size-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="size-4" aria-hidden="true" />
          )}
        </Button>
        {isInNow && (canManage || can('topics.review')) && (
          <Link to={`/topics/${topic.id}`} className={buttonVariants({ variant: 'outline' })}>
            {t(canManage ? 'topics.admin.label' : 'topics.duplicates.check')}
          </Link>
        )}
        {!isInNow && canManage && <TopicAdminActions topic={topic} />}
      </div>
    </header>
  );
}
