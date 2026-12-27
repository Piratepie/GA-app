import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/lib/dates';
import { useSessionUpdates, useVotingSession } from '../api';
import { SessionBody } from '../VotingSessionPage';
import { RunningVote } from './RunningVote';
import { SessionStatusBadge } from './SessionBadges';

/** A vote in the plenary, where people can vote without leaving it. */
export function CurrentVote({
  summary,
  isRow = false,
}: {
  summary: VotingSessionSummaryDto;
  /** Inside a row that already has the name and the status. */
  isRow?: boolean;
}) {
  const { t } = useTranslation();
  const { data } = useVotingSession(summary.id);
  useSessionUpdates(summary.id, summary.canManage);
  const session = data ?? summary;
  const headingId = `vote-${summary.id}`;
  const body = (
    <>
      {data?.canManage && data.status === 'OPEN' && <RunningVote session={data} />}
      {data ? <SessionBody session={data} /> : <Skeleton className="h-32 w-full" />}
      <Link
        to={`/voting/${summary.id}${summary.canManage ? '/manage' : ''}`}
        className="inline-flex min-h-11 items-center text-sm font-semibold text-esn-cyan-text underline-offset-4 hover:underline"
      >
        {t(summary.canManage ? 'voting.manage.actions' : 'voting.toVotePage')}
      </Link>
    </>
  );
  if (isRow) return <div className="space-y-4">{body}</div>;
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
      {body}
    </section>
  );
}
