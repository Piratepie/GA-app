import { Vote } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { usePendingVotes } from '../api';

/** Counts the seats somebody still has to vote for. The user's event stream keeps it current. */
export function PendingVotesBanner({ isInCard = false }: { isInCard?: boolean }) {
  const { t } = useTranslation();
  const { data } = usePendingVotes();
  const sessions = data?.sessions ?? [];
  const count = sessions.reduce((sum, session) => sum + session.tickets.length, 0);
  const [first] = sessions;
  if (!first) return null;
  const seats = new Set(sessions.flatMap(({ tickets }) => tickets.map(({ label }) => label)));

  return (
    <section
      aria-labelledby="pending-votes"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 p-4',
        !isInCard && 'rounded-xl border-2 border-primary bg-background',
      )}
    >
      <div className="min-w-0">
        <h2 id="pending-votes" className="flex items-center gap-2 font-semibold">
          <Vote className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          {t('voting.toCast', { count })}
        </h2>
        <p className="text-sm break-words text-muted-foreground">
          {t('voting.toCastFor', { seats: [...seats].join(', ') })}
        </p>
      </div>
      <Link
        to={sessions.length === 1 ? `/voting/${first.sessionId}` : '/voting'}
        className={buttonVariants()}
      >
        {t('voting.voteNow')}
      </Link>
    </section>
  );
}
