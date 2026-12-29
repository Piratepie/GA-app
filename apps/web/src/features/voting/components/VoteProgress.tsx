import {
  lacksQuorum,
  type PendingVotesDto,
  type VotingResultsDto,
  type VotingSessionDto,
  type VotingSessionSummaryDto,
  VotingSessionType,
} from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Donut } from '@/components/ui/donut';
import { resultRows } from '../domain/resultRows';
import { isOnForm } from '../domain/session';
import { countTurnout } from '../domain/turnout';
import { useVotingResults, useVotingSession } from '../queries';
import { BallotDonut, OutcomeBadge } from './BallotOutcome';

type Seats = PendingVotesDto['sessions'][number]['tickets'];

/** How far a vote is, on its line in the list: your seats, the turnout or what was decided. */
export function VoteProgress({
  session,
  seats,
}: {
  session: VotingSessionSummaryDto;
  /** Those of somebody who still has to vote for at least one of them. */
  seats: Seats | undefined;
}) {
  const { t } = useTranslation();
  if (session.resultsPublished) return <Decided id={session.id} />;
  if (!seats) return session.canManage && <Counted id={session.id} />;
  return (
    <>
      <span className="block text-muted-foreground">{t('voting.yourSeats')}</span>
      <b>{seats.map(({ label }) => label).join(', ')}</b>
    </>
  );
}

/** For who runs the vote: how many seats have voted, or are present. */
function Counted({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data } = useVotingSession(id);
  if (!data) return null;
  if (data.type === VotingSessionType.ROLL_CALL) {
    const present = data.tickets.filter((ticket) => ticket.presentAt).length;
    return <Attendance present={present} total={data.tickets.length} />;
  }
  if (isOnForm(data) && data.startsAt) return <Voted session={data} />;
  return (
    <span className="text-muted-foreground">
      {t('voting.checks.seats.ok', { count: data.tickets.length })}
    </span>
  );
}

function Voted({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { voted, total } = countTurnout(session);
  return (
    <Ring part={voted} total={total}>
      {t('voting.control.turnout', { voted, total })}
    </Ring>
  );
}

function Attendance({ present, total }: { present: number; total: number }) {
  const { t } = useTranslation();
  return (
    <Ring part={present} total={total}>
      {t('voting.rollCall.presentCount', { present, total })}
    </Ring>
  );
}

function Ring({ part, total, children }: { part: number; total: number; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Donut
        className="w-11 shrink-0"
        parts={[{ id: 'part', label: '', value: part, color: 'text-primary' }]}
        total={total}
      />
      <b className="tabular-nums">{children}</b>
    </div>
  );
}

function Decided({ id }: { id: string }) {
  const { data } = useVotingResults(id, true);
  if (!data) return null;
  if (!data.attendance) return <Outcomes results={data} />;
  const { present, absent } = data.attendance;
  return <Attendance present={present.length} total={present.length + absent.length} />;
}

/** What every ballot decided, with the ring of the first one. */
function Outcomes({ results: { ballots, quorum } }: { results: VotingResultsDto }) {
  const { t } = useTranslation();
  const isWithoutQuorum = lacksQuorum(quorum);
  const [first] = ballots;
  if (!first) return null;
  return (
    <div className="flex items-center gap-3">
      <BallotDonut
        isSmall
        ballot={first}
        rows={resultRows(first, {
          abstained: t('voting.results.abstentions'),
          absent: t('voting.results.absent'),
        })}
        winnerId={isWithoutQuorum ? null : first.winnerOptionId}
      />
      <div className="flex min-w-0 flex-wrap gap-1">
        {ballots.map((ballot) => (
          <OutcomeBadge key={ballot.ballotId} ballot={ballot} isWithoutQuorum={isWithoutQuorum} />
        ))}
      </div>
    </div>
  );
}
