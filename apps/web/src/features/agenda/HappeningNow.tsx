import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PendingVotesBanner, usePendingVotes } from '@/features/voting';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { useAgenda } from './api';

/** The first thing on the home page: what the assembly does now, and the vote somebody still owes. */
export function HappeningNow() {
  const { config } = usePublicConfig();
  if (config.hideAgenda) return config.hideVoting ? null : <PendingVotesBanner />;
  return <AssemblyCard hasVotes={!config.hideVoting} />;
}

function AssemblyCard({ hasVotes }: { hasVotes: boolean }) {
  const { t } = useTranslation();
  const { data: agenda, isLoading: isAgendaLoading } = useAgenda('');
  const { event, isLoading: isEventLoading } = useCurrentEvent();
  const { isLoading: areVotesLoading } = usePendingVotes(hasVotes);
  // Everything at once and as high as what comes, so that the page does not jump under a finger.
  if (isAgendaLoading || isEventLoading || areVotesLoading) {
    return <Skeleton className="h-24 w-full" />;
  }

  const index = agenda?.items.findIndex((item) => item.id === agenda.currentItemId) ?? -1;
  const current = agenda?.items[index];
  const start = event?.startsOn && formatDate(event.startsOn, 'UTC');
  return (
    <div className="divide-y divide-border rounded-xl border-2 border-primary bg-background">
      {hasVotes && <PendingVotesBanner isInCard />}
      <section
        aria-labelledby="happening-now"
        className="flex flex-wrap items-center justify-between gap-3 p-4"
      >
        <div className="min-w-0" aria-live="polite">
          <p className="text-sm font-semibold text-muted-foreground">
            {current
              ? t('now.itemOf', { number: index + 1, total: agenda?.items.length })
              : t(event ? 'dashboard.currentAssembly' : 'now.title')}
          </p>
          <h2 id="happening-now" className="text-xl font-bold">
            {current?.title ?? event?.name ?? t('agenda.noEvent')}
          </h2>
          {!current && start && (
            <p className="text-sm text-muted-foreground">
              {t('dashboard.startsOn', { date: start })}
            </p>
          )}
        </div>
        {event && (
          <Link
            to={current ? '/now' : '/agenda'}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t(current ? 'dashboard.followNow' : 'dashboard.toAgenda')}
          </Link>
        )}
      </section>
    </div>
  );
}
