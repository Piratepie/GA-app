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
import { isAgendaShown } from './domain/visibility';
import { useAgenda } from './queries';

/** The first thing on the home page: whether the assembly is live, and the vote somebody still owes. */
export function HappeningNow() {
  const { config } = usePublicConfig();
  if (config.hideAgenda) return config.hideVoting ? null : <PendingVotesBanner />;
  return <AssemblyStatus hasVotes={!config.hideVoting} />;
}

/** Only which assembly it is and the way to it. What goes on there is on Now. */
function AssemblyStatus({ hasVotes }: { hasVotes: boolean }) {
  const { t } = useTranslation();
  const { data: agenda, isLoading: isAgendaLoading } = useAgenda('');
  const { event, isLoading: isEventLoading } = useCurrentEvent();
  const { data: pending, isLoading: areVotesLoading } = usePendingVotes(hasVotes);
  // Everything at once and as high as what comes, so that the page does not jump under a finger.
  if (isAgendaLoading || isEventLoading || areVotesLoading) {
    return <Skeleton className="h-20 w-full" />;
  }

  const owesVote = hasVotes && Boolean(pending?.sessions.length);
  const live = agenda?.currentItemId ? agenda.event : null;
  const shown = live ?? event;
  // Not every event has an agenda, and a draft is only for the team.
  const hasAgenda = agenda !== undefined && isAgendaShown(agenda);
  return (
    <>
      <section
        aria-labelledby="happening-now"
        className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"
      >
        <div className="min-w-0 space-y-1" aria-live="polite">
          {live && <LiveLabel>{t('dashboard.live')}</LiveLabel>}
          <h2
            id="happening-now"
            className="font-display text-2xl leading-tight font-semibold wrap-anywhere sm:text-3xl"
          >
            {shown?.name ?? t('agenda.noEvent')}
          </h2>
          {!live && event?.startsOn && (
            <p className="text-muted-foreground">
              {t('dashboard.startsOn', { date: formatDate(event.startsOn, 'UTC') })}
            </p>
          )}
        </div>
        {hasAgenda && (
          <Link
            to={live ? '/now' : '/agenda'}
            aria-labelledby="happening-now-link happening-now"
            className={buttonVariants({ variant: owesVote ? 'outline' : 'default' })}
          >
            <span id="happening-now-link">
              {t(live ? 'dashboard.followNow' : 'dashboard.toAgenda')}
            </span>
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        )}
      </section>
      {owesVote && <PendingVotesBanner />}
    </>
  );
}
