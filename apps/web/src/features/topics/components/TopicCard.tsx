import type { TopicDto } from '@ga-app/shared';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ItemFact, ItemHeader } from '@/components/layout/ItemHeader';
import { FollowButton } from '@/components/notifications/FollowButton';
import { CategoryLabel } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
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
    <ItemHeader
      title={topic.name}
      above={isInNow ? undefined : topic.event.name}
      back={isInNow ? undefined : { to: '/topics', label: t('topics.back') }}
      badges={
        <>
          <CategoryLabel color={topic.category.color} name={topic.category.name} />
          <TopicStatusBadge topic={topic} />
        </>
      }
      facts={facts.map((fact) => <ItemFact key={String(fact)}>{fact}</ItemFact>)}
      actions={
        <>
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
        </>
      }
    >
      {topic.subjects.length > 0 && <Subjects subjects={topic.subjects} />}
    </ItemHeader>
  );
}
