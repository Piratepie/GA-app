import {
  type VotingSessionDto,
  VotingSessionStatus,
  VotingSessionType,
  type VotingTicketDto,
} from '@ga-app/shared';
import { ArrowRight, Check, CheckCircle2, Info, UserCheck, Vote, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { PagePart, PageParts } from '@/components/layout/PagePart';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Facts } from '@/components/ui/facts';
import { FloatingLink } from '@/components/ui/floating-link';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Segments } from '@/components/ui/segments';
import { LinkedDates } from '@/features/calendar';
import { cn } from '@/lib/cn';
import { formatShare } from '@/lib/formatShare';
import { BallotForm } from './components/BallotForm';
import { ballotList } from './components/BallotOption';
import { BallotToRead } from './components/BallotToRead';
import { PlannedTimes } from './components/PlannedTimes';
import { ResultsView } from './components/ResultsView';
import { SeatLine } from './components/SeatLine';
import { VoteFacts } from './components/VoteFacts';
import { VotePage } from './components/VotePage';
import { VoteReceipt } from './components/VoteReceipt';
import { isAbsent } from './domain/seats';
import { isOnForm, isOver } from './domain/session';
import { useSubmitVote, useVotingResults, useVotingSession } from './queries';
import { useVotingAccess } from './useVotingAccess';

export function VotingSessionPage() {
  const { id = '' } = useParams();
  return <VotingSession key={id} id={id} />;
}

/** A vote: what it is, and below that the ballots, the receipt or the result. */
export function VotingSession({
  id,
  isInNow = false,
}: {
  id: string;
  /** On the page Now nobody runs the vote. */
  isInNow?: boolean;
}) {
  const { t } = useTranslation();
  const { canManage, canCheck } = useVotingAccess();
  const query = useVotingSession(id);

  if (!query.data) return <PageNotLoaded error={query.error} />;
  const session = query.data;
  const isRollCall = session.type === VotingSessionType.ROLL_CALL;

  const description = session.description && (
    <p className="max-w-prose wrap-anywhere whitespace-pre-wrap">{session.description}</p>
  );

  return (
    <VotePage session={session} isInNow={isInNow} isNarrow={votingSeats(session).length > 0}>
      {votingSeats(session).length > 0 ? (
        <div className="space-y-6">
          {description}
          <SessionBody session={session} />
        </div>
      ) : (
        <PageParts>
          {/* On a phone the ballots matter more. */}
          <PagePart isLined icon={Info} title={t('common.details')} className="max-lg:order-last">
            <VoteFacts session={session} />
            {description}
            <LinkedDates type="VOTE" id={session.id} name={session.name} isReadOnly />
          </PagePart>
          {session.resultsPublished ? (
            <Results id={session.id} />
          ) : (
            <PagePart
              isLined
              icon={isRollCall ? UserCheck : Vote}
              title={t(isRollCall ? 'voting.tabs.rollCall' : 'voting.ballots.title')}
            >
              <SessionBody session={session} />
            </PagePart>
          )}
        </PageParts>
      )}
      {canCheck && !isInNow && (
        <FloatingLink
          to={`/voting/${session.id}/manage`}
          label={t(canManage ? 'voting.manage.open' : 'voting.manage.inspect')}
          icon={Wrench}
          variant="manage"
        />
      )}
    </VotePage>
  );
}

/** The seats somebody can vote with right now, also after they did. */
const votingSeats = (session: VotingSessionDto) =>
  isOnForm(session) && session.status === VotingSessionStatus.OPEN
    ? session.tickets.filter((ticket) => ticket.isOwn && !isAbsent(ticket))
    : [];

/** What somebody can do or see in a vote now: the ballots, their receipt, the result or a notice. */
function SessionBody({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const ownSeats = session.tickets.filter((ticket) => ticket.isOwn);
  if (session.type === VotingSessionType.ROLL_CALL)
    return <RollCallNotice session={session} seats={ownSeats} />;
  const absent = isOnForm(session) && !isOver(session) ? ownSeats.filter(isAbsent) : [];
  const voting = votingSeats(session);
  if (voting.length > 0) {
    return (
      <div className="space-y-5">
        <AbsentNotice seats={absent} />
        <VotingBooth session={session} seats={voting} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AbsentNotice seats={absent} />
      {/* The notice above already says why somebody cannot vote in an open vote */}
      {(absent.length === 0 || session.status !== VotingSessionStatus.OPEN) && (
        <div role="status" className="space-y-1 text-sm text-muted-foreground">
          <p>{t(noticeKey(session, ownSeats.length > 0))}</p>
          <PlannedTimes session={session} />
          <CountryVoter session={session} />
        </div>
      )}
      {ownSeats.length > 0 && (
        <SeatList seats={ownSeats} hasVoted={isOnForm(session) && isOver(session)} />
      )}
      <div className={ballotList}>
        {session.ballots.map((ballot) => (
          <BallotToRead key={ballot.id} ballot={ballot} />
        ))}
      </div>
    </div>
  );
}

/** Which of somebody's seats cannot vote, because they missed the last roll call. */
function AbsentNotice({ seats }: { seats: VotingTicketDto[] }) {
  const { t } = useTranslation();
  if (seats.length === 0) return null;
  return (
    <Alert variant="warning">
      {t('voting.blocked.notice', { seats: seats.map(({ label }) => label).join(', ') })}
    </Alert>
  );
}

function noticeKey(session: VotingSessionDto, hasSeat: boolean): string {
  if (session.status === VotingSessionStatus.ENDED) return 'voting.notice.ended';
  if (session.type === VotingSessionType.IMMEDIATE) return 'voting.notice.immediate';
  if (session.status === VotingSessionStatus.OPEN) return 'voting.notice.noSeat';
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

/** After a vote also whether each of them voted. */
function SeatList({ seats, hasVoted = false }: { seats: VotingTicketDto[]; hasVoted?: boolean }) {
  const { t } = useTranslation();
  if (!hasVoted) {
    return (
      <Facts
        className="sm:grid-cols-1"
        facts={[[t('voting.yourSeats'), seats.map(({ label }) => label).join(', ')]]}
      />
    );
  }
  return (
    <section aria-labelledby="own-seats" className="max-w-2xl">
      <h2 id="own-seats" className="border-b border-border pb-2 text-lg font-semibold">
        {t('voting.yourSeats')}
      </h2>
      <ul className="divide-y divide-border">
        {seats.map((seat) => (
          <li key={seat.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0 wrap-anywhere">{seat.label}</span>
            <Badge variant={seat.votedAt ? 'success' : 'secondary'}>
              {t(seat.votedAt ? 'voting.ticketStatus.VOTED' : 'voting.didNotVote')}
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}

function rollCallKey(session: VotingSessionDto, hasSeat: boolean): string {
  if (!hasSeat) return 'voting.rollCall.noSeat';
  return session.status === VotingSessionStatus.OPEN
    ? 'voting.rollCall.scanToCheckIn'
    : 'voting.rollCall.notOpen';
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
      <div role="status" className="space-y-1">
        <p
          className={cn(isPresent && 'flex items-center gap-2 text-xl font-semibold text-success')}
        >
          {isPresent && <CheckCircle2 className="size-6 shrink-0" aria-hidden="true" />}
          {isPresent
            ? t('voting.rollCall.youArePresent')
            : t(rollCallKey(session, seats.length > 0))}
        </p>
        <CountryVoter session={session} />
      </div>
      {seats.length > 0 && <SeatList seats={seats} />}
    </div>
  );
}

function VotingBooth({ session, seats }: { session: VotingSessionDto; seats: VotingTicketDto[] }) {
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
    <div className="space-y-5">
      <div className="space-y-3">
        {seats.length > 1 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Segments
              label={t('voting.chooseSeat')}
              value={selected.id}
              // Stay on this seat after voting, so its receipt remains visible.
              onChange={setSelectedId}
              options={seats.map((seat) =>
                votedAt(seat)
                  ? {
                      id: seat.id,
                      label: `${seat.label} ${t('voting.ticketStatus.VOTED')}`,
                      icon: Check,
                    }
                  : { id: seat.id, label: seat.label },
              )}
            />
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {t('voting.seatsVoted', {
                voted: seats.filter(votedAt).length,
                total: seats.length,
              })}
            </p>
          </div>
        )}
        {!receipt && (
          <div className="space-y-0.5">
            <SeatLine
              label={selected.label}
              share={session.isWeighted ? formatShare(selected.weight, session.totalWeight) : null}
            />
            {session.type === VotingSessionType.FORM_PUBLIC && (
              <p className="text-sm text-muted-foreground">{t('voting.publicVoteNotice')}</p>
            )}
          </div>
        )}
      </div>

      {receipt ? (
        <>
          <VoteReceipt
            title={t('voting.recorded')}
            votedAt={receipt}
            timeZone={session.timezone}
            isSecret={session.type === VotingSessionType.FORM_SECRET}
          />
          {nextSeat && (
            <Button onClick={() => setSelectedId(nextSeat.id)}>
              {t('voting.nextSeat', { seat: nextSeat.label })}
              <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Button>
          )}
        </>
      ) : (
        <BallotForm
          key={selected.id}
          ballots={session.ballots}
          seatLabel={selected.label}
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
