import {
  VotingSessionStatus,
  type VotingSessionSummaryDto,
  VotingSessionType,
} from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/lib/dates';
import { useSessionUpdates, useVotingSession } from '../queries';
import { SessionBody } from '../VotingSessionPage';
import { RunningVote } from './RunningVote';
import { SessionStatusBadge } from './SessionBadges';

/** A vote in the plenary, where people can vote without leaving it. */
export function CurrentVote({
  summary,
  isRow = false,
  isPrimary = false,
}: {
  summary: VotingSessionSummaryDto;
  isPrimary?: boolean;
  /** Inside a row that already has the name and the status. */
  isRow?: boolean;
}) {
  const { t } = useTranslation();
  const { data } = useVotingSession(summary.id);
  useSessionUpdates(summary.id, summary.canManage);
  const session = data ?? summary;
  const sessionLink = (
    <Link
      to={`/voting/${summary.id}${summary.canManage ? '/manage' : ''}`}
      className="inline-flex min-h-11 items-center text-sm font-semibold sm:pointer-fine:min-h-9 text-esn-cyan-text underline-offset-4 hover:underline"
    >
      {t(summary.canManage ? 'voting.manage.actions' : 'voting.toVotePage')}
    </Link>
  );

  // The fetched vote can open before the plenary's prepared-vote list updates.
  if (isRow) {
    return (
      <div className="space-y-4">
        {!data ? (
          <Skeleton className="h-32 w-full" />
        ) : data.status === VotingSessionStatus.READY ? (
          <SessionBody session={data} />
        ) : null}
        {sessionLink}
      </div>
    );
  }

  const headingId = `vote-${summary.id}`;
  const running = data?.canManage && data.status === VotingSessionStatus.OPEN ? data : null;
  const hasSeat = data?.tickets.some((ticket) => ticket.isOwn);
  const hasBallot =
    session.status === VotingSessionStatus.OPEN &&
    hasSeat &&
    session.type !== VotingSessionType.ROLL_CALL;
  const Heading = isPrimary ? 'h1' : 'h2';
  // Who only runs the vote sees how it goes, and not a ballot they cannot use.
  const isDesk = running !== null && !hasSeat && running.type !== VotingSessionType.ROLL_CALL;
  return (
    <section aria-labelledby={headingId} className="space-y-4 sm:space-y-5">
      <header className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Heading
            id={headingId}
            className="text-xl leading-tight font-semibold wrap-anywhere sm:text-2xl"
          >
            {session.name}
          </Heading>
          <SessionStatusBadge session={session} />
        </div>
        {session.status === VotingSessionStatus.OPEN && session.endsAt && (
          <p className="text-sm text-muted-foreground">
            {t('voting.closesAt', { time: formatDateTime(session.endsAt, session.timezone) })}
          </p>
        )}
      </header>
      {running && <RunningVote session={running} />}
      {!isDesk &&
        (data ? <SessionBody session={data} isInPlenary /> : <Skeleton className="h-32 w-full" />)}
      {(!hasBallot || data?.canManage) && sessionLink}
    </section>
  );
}
