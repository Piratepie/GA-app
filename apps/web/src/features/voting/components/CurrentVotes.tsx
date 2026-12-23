import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/lib/dates';
import { useVotingSession, useVotingSessions } from '../api';
import { selectCurrentVotes } from '../currentVotes';
import { SessionBody } from '../VotingSessionPage';
import { SessionStatusBadge } from './SessionBadges';

/** The votes that matter at this moment in the plenary, where people can vote without leaving it. */
export function CurrentVotes({
  eventId,
  linkedSessionId,
}: {
  eventId: string;
  /** The vote of the current agenda item. */
  linkedSessionId: string | null;
}) {
  const { data } = useVotingSessions({ archived: false, eventId: '' });
  return selectCurrentVotes(data?.sessions ?? [], eventId, linkedSessionId).map((session) => (
    <CurrentVote key={session.id} summary={session} />
  ));
}

function CurrentVote({ summary }: { summary: VotingSessionSummaryDto }) {
  const { t } = useTranslation();
  const { data } = useVotingSession(summary.id);
  const session = data ?? summary;
  const headingId = `vote-${summary.id}`;
  return (
    <section
      aria-labelledby={headingId}
      className="space-y-4 rounded-xl border-2 border-primary bg-background p-4 sm:p-5"
    >
      <header className="space-y-1">
        <SessionStatusBadge status={session.status} />
        <h2 id={headingId} className="text-xl font-bold break-words">
          {session.name}
        </h2>
        {session.status === 'OPEN' && session.endsAt && (
          <p className="text-sm font-medium">
            {t('voting.closesAt', { time: formatDateTime(session.endsAt, session.timezone) })}
          </p>
        )}
      </header>
      {data ? <SessionBody session={data} /> : <Skeleton className="h-32 w-full" />}
      <Link
        to={`/voting/${summary.id}`}
        className="inline-flex min-h-11 items-center text-sm font-semibold text-esn-cyan-text underline-offset-4 hover:underline"
      >
        {t('voting.toVotePage')}
      </Link>
    </section>
  );
}
