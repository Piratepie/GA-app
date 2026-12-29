import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { LiveLabel } from '@/components/ui/live-label';
import { Skeleton } from '@/components/ui/skeleton';
import { PendingVotesBanner, usePendingVotes } from '@/features/voting';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { programmePosition } from './domain/position';
import { useAgenda } from './queries';

const BIG = 'font-display text-2xl leading-tight font-semibold wrap-anywhere sm:text-3xl';

/** The first thing on the home page: what the assembly does now, and the vote somebody still owes. */
export function HappeningNow() {
  const { config } = usePublicConfig();
  if (config.hideAgenda) return config.hideVoting ? null : <PendingVotesBanner />;
  return <AssemblyStatus hasVotes={!config.hideVoting} />;
}

function AssemblyStatus({ hasVotes }: { hasVotes: boolean }) {
  const { t } = useTranslation();
  const { data: agenda, isLoading: isAgendaLoading } = useAgenda('');
  const { event, isLoading: isEventLoading } = useCurrentEvent();
  const { data: pending, isLoading: areVotesLoading } = usePendingVotes(hasVotes);
  // Everything at once and as high as what comes, so that the page does not jump under a finger.
  if (isAgendaLoading || isEventLoading || areVotesLoading) {
    return <Skeleton className="h-28 w-full" />;
  }

  const { items, currentItemId } = agenda ?? { items: [], currentItemId: null };
  const { current } = programmePosition({ items, currentItemId });
  const owesVote = hasVotes && Boolean(pending?.sessions.length);
  return (
    <div className="space-y-6">
      <section aria-labelledby="happening-now" className="space-y-5">
        <div className="max-w-4xl space-y-3" aria-live="polite">
          {current && <LiveLabel>{t('agenda.now')}</LiveLabel>}
          {current && (
            <p id="happening-now-item" className={BIG}>
              {current.title}
            </p>
          )}
          <h2
            id="happening-now"
            className={current ? 'font-normal wrap-anywhere text-muted-foreground' : BIG}
          >
            {event?.name ?? t('agenda.noEvent')}
          </h2>
          {!current && event?.startsOn && (
            <p className="text-muted-foreground">
              {t('dashboard.startsOn', { date: formatDate(event.startsOn, 'UTC') })}
            </p>
          )}
        </div>
        {event && (
          <Link
            to={current ? '/now' : '/agenda'}
            aria-labelledby={`happening-now-link ${current ? 'happening-now-item' : 'happening-now'}`}
            className={buttonVariants({ variant: owesVote ? 'outline' : 'default' })}
          >
            <span id="happening-now-link">
              {t(current ? 'dashboard.followNow' : 'dashboard.toAgenda')}
            </span>
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        )}
      </section>
      {owesVote && <PendingVotesBanner />}
    </div>
  );
}
