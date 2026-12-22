import { Vote } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { usePendingVotes } from '../api';

/** Counts the seats somebody still has to vote for. The user's event stream keeps it current. */
export function PendingVotesBanner() {
  const { t } = useTranslation();
  const { data } = usePendingVotes();
  const sessions = data?.sessions ?? [];
  const count = sessions.reduce((sum, session) => sum + session.tickets.length, 0);
  const [first] = sessions;
  if (!first) return null;

  return (
    <section
      aria-labelledby="pending-votes"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-primary bg-background p-4"
    >
      <h2 id="pending-votes" className="flex items-center gap-2 font-semibold">
        <Vote className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        {t('voting.toCast', { count })}
      </h2>
      <Link
        to={sessions.length === 1 ? `/voting/${first.sessionId}` : '/voting'}
        className={buttonVariants()}
      >
        {t('voting.voteNow')}
      </Link>
    </section>
  );
}
