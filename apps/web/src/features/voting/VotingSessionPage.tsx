import {
  type VotingSessionDto,
  VotingSessionStatus,
  VotingSessionType,
  type VotingTicketDto,
} from '@ga-app/shared';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { choiceClass } from '@/components/ui/choice';
import { Facts } from '@/components/ui/facts';
import { NotLoaded } from '@/components/ui/not-loaded';
import { LinkedDates } from '@/features/calendar';
import { useAuth } from '@/lib/AuthContext';
import { BallotCard } from './components/BallotCard';
import { BallotForm } from './components/BallotForm';
import { PlannedTimes } from './components/PlannedTimes';
import { ResultsView } from './components/ResultsView';
import { SeatLine } from './components/SeatLine';
import { BesideVoteInfo } from './components/VoteInfo';
import { VotePage } from './components/VotePage';
import { VoteReceipt } from './components/VoteReceipt';
import { roleInVote, VotingRole } from './domain/access';
import { useSubmitVote, useVotingResults, useVotingSession } from './queries';

export function VotingSessionPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const query = useVotingSession(id);

  if (!query.data) return <PageNotLoaded error={query.error} />;
  const session = query.data;

  const action = session.canManage && (
    <Link to={`/voting/${session.id}/manage`} className={buttonVariants({ variant: 'outline' })}>
      {t(
        roleInVote(session, isAdmin) === VotingRole.Auditor
          ? 'voting.manage.inspect'
          : 'voting.manage.open',
      )}
    </Link>
  );
  return (
    <VotePage session={session} actions={action}>
      <BesideVoteInfo session={session}>
        <SessionBody session={session} />
        <LinkedDates type="VOTE" id={session.id} name={session.name} />
      </BesideVoteInfo>
    </VotePage>
  );
}

/** What somebody can do or see in a vote now: the ballots, their receipt, the result or a notice. */
export function SessionBody({
  session,
  isInPlenary = false,
}: {
  session: VotingSessionDto;
  isInPlenary?: boolean;
}) {
  const { t } = useTranslation();
  if (session.resultsPublished) return <Results id={session.id} />;

  const ownSeats = session.tickets.filter((ticket) => ticket.isOwn);
  if (ownSeats.length > 0 && session.status === VotingSessionStatus.OPEN) {
    return <VotingBooth session={session} seats={ownSeats} isInPlenary={isInPlenary} />;
  }
  if (session.type === VotingSessionType.ROLL_CALL)
    return <RollCallNotice session={session} seats={ownSeats} />;

  return (
    <div className="space-y-4">
      <Alert variant="info">
        <p>{t(noticeKey(session, ownSeats.length > 0))}</p>
        <PlannedTimes session={session} />
        <CountryVoter session={session} />
      </Alert>
      {!isInPlenary && (
        <>
          {ownSeats.length > 0 && <SeatList seats={ownSeats} />}
          <ul className="space-y-4">
            {session.ballots.map((ballot) => (
              <li key={ballot.id}>
                <BallotCard ballot={ballot} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function noticeKey(session: VotingSessionDto, hasSeat: boolean): string {
  if (session.status === VotingSessionStatus.OPEN) return 'voting.notice.noSeat';
  if (session.status === VotingSessionStatus.ENDED) return 'voting.notice.ended';
  if (session.type === VotingSessionType.IMMEDIATE) return 'voting.notice.immediate';
  return hasSeat ? 'voting.notice.notStarted' : 'voting.notice.notStartedNoSeat';
}

/** Tells somebody without a seat who votes for their country. */
function CountryVoter({ session: { type, countryVoter } }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  if (!countryVoter) return null;
  const { seat, name } = countryVoter;
  if (!name) return <p>{t('voting.countryVoter.free', { seat })}</p>;
  return (
    <p>
      {t(
        type === VotingSessionType.ROLL_CALL
          ? 'voting.countryVoter.checksIn'
          : 'voting.countryVoter.votes',
        {
          name,
          seat,
        },
      )}
    </p>
  );
}

function SeatList({ seats }: { seats: VotingTicketDto[] }) {
  const { t } = useTranslation();
  return (
    <Facts
      className="sm:grid-cols-1"
      facts={[[t('voting.yourSeats'), seats.map(({ label }) => label).join(', ')]]}
    />
  );
}

function RollCallNotice({
  session,
  seats,
}: {
  session: VotingSessionDto;
  seats: VotingTicketDto[];
}) {
  const { t } = useTranslation();
  const isPresent = seats.some((seat) => seat.presentAt);
  return (
    <div className="space-y-4">
      <Alert variant={isPresent ? 'success' : 'info'}>
        <p>
          {isPresent
            ? t('voting.rollCall.youArePresent')
            : t(seats.length > 0 ? 'voting.rollCall.scanToCheckIn' : 'voting.rollCall.noSeat')}
        </p>
        <CountryVoter session={session} />
      </Alert>
      {seats.length > 0 && <SeatList seats={seats} />}
    </div>
  );
}

function VotingBooth({
  session,
  seats,
  isInPlenary,
}: {
  session: VotingSessionDto;
  seats: VotingTicketDto[];
  isInPlenary: boolean;
}) {
  const { t } = useTranslation();
  const submitVote = useSubmitVote(session.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<Record<string, string>>({});

  const votedAt = (seat: VotingTicketDto) => seat.votedAt ?? receipts[seat.id] ?? null;
  const selected =
    seats.find((seat) => seat.id === selectedId) ??
    seats.find((seat) => !votedAt(seat)) ??
    seats[0];
  if (!selected) return null;
  const receipt = votedAt(selected);
  const nextSeat = seats.find((seat) => !votedAt(seat));

  return (
    <div className={isInPlenary ? 'space-y-4' : 'space-y-5'}>
      {seats.length === 1 ? (
        <SeatLine label={selected.label} weight={session.isWeighted ? selected.weight : null} />
      ) : (
        <section aria-labelledby="seat-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id="seat-heading" className="text-base font-semibold">
              {t('voting.chooseSeat')}
            </h2>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {t('voting.seatsVoted', {
                voted: seats.filter(votedAt).length,
                total: seats.length,
              })}
            </p>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
            {seats.map((seat) => (
              <button
                key={seat.id}
                type="button"
                aria-pressed={seat.id === selected.id}
                // Stay on this seat after voting, so its receipt remains visible.
                onClick={() => setSelectedId(seat.id)}
                className={choiceClass}
              >
                <span className="min-w-0 flex-1 wrap-anywhere">{seat.label}</span>
                <span className="flex items-center gap-1.5 text-sm font-normal text-muted-foreground">
                  {votedAt(seat) ? (
                    <>
                      <Check className="size-4 text-success" aria-hidden="true" />
                      {t('voting.ticketStatus.VOTED')}
                    </>
                  ) : (
                    session.isWeighted && t('voting.weight', { count: seat.weight })
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {session.type === VotingSessionType.FORM_PUBLIC && !receipt && (
        <p className="text-sm text-muted-foreground">{t('voting.publicVoteNotice')}</p>
      )}
      {receipt ? (
        <>
          <VoteReceipt
            title={t('voting.recorded')}
            votedAt={receipt}
            timeZone={session.timezone}
            isSecret={session.type === VotingSessionType.FORM_SECRET}
          />
          {nextSeat && (
            <Button
              size="lg"
              className="mx-auto flex max-sm:w-full"
              onClick={() => setSelectedId(nextSeat.id)}
            >
              {t('voting.nextSeat')}
            </Button>
          )}
        </>
      ) : (
        <BallotForm
          key={selected.id}
          ballots={session.ballots}
          seatLabel={selected.label}
          isCompact={isInPlenary}
          onSubmit={async (input) => {
            const result = await submitVote.mutateAsync({ ticketId: selected.id, ...input });
            setSelectedId(selected.id);
            setReceipts((prev) => ({ ...prev, [selected.id]: result.votedAt }));
            return result;
          }}
        />
      )}
    </div>
  );
}

function Results({ id }: { id: string }) {
  const query = useVotingResults(id, true);
  if (!query.data) return <NotLoaded error={query.error} />;
  return <ResultsView results={query.data} />;
}
