import type { VotingSessionDto, VotingTicketDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { BackLink } from '@/components/layout/BackLink';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { LinkedDates } from '@/features/calendar';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useSubmitVote, useVotingResults, useVotingSession } from './api';
import { BallotForm } from './components/BallotForm';
import { ResultsView } from './components/ResultsView';
import { SessionStatusBadge, SessionTypeBadge } from './components/SessionBadges';
import { VoteReceipt } from './components/VoteReceipt';

export function VotingSessionPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const query = useVotingSession(id);

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (!query.data) return <Alert variant="error">{errorMessage(query.error)}</Alert>;
  const session = query.data;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <BackLink to="/voting">{t('voting.back')}</BackLink>
        <div className="flex flex-wrap gap-2">
          <SessionStatusBadge status={session.status} />
          <SessionTypeBadge type={session.type} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight break-words text-foreground">
          {session.name}
        </h1>
        {session.description && (
          <p className="text-base whitespace-pre-wrap text-muted-foreground">
            {session.description}
          </p>
        )}
        {session.status === 'OPEN' && session.endsAt && (
          <p className="text-sm font-medium text-foreground">
            {t('voting.closesAt', { time: formatDateTime(session.endsAt, session.timezone) })}
          </p>
        )}
        {session.plannedOpening && (
          <p className="text-sm font-medium text-foreground">
            {t('voting.plan.summary', {
              start: formatDateTime(session.plannedOpening.startsAt, config.timezone),
              end: formatDateTime(session.plannedOpening.endsAt, config.timezone),
            })}
          </p>
        )}
        {session.canManage && (
          <Link
            to={`/voting/${session.id}/manage`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {t('voting.manage.open')}
          </Link>
        )}
      </header>

      <SessionBody session={session} />
      <LinkedDates type="VOTE" id={session.id} name={session.name} />
    </div>
  );
}

/** What somebody can do or see in a vote now: the ballots, their receipt, the result or a notice. */
export function SessionBody({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  if (session.resultsPublished) return <Results id={session.id} />;

  const ownSeats = session.tickets.filter((ticket) => ticket.isOwn);
  if (ownSeats.length > 0 && session.status === 'OPEN') {
    return <VotingBooth session={session} seats={ownSeats} />;
  }
  if (session.type === 'ROLL_CALL') return <RollCallNotice session={session} seats={ownSeats} />;

  return (
    <div className="space-y-4">
      <Alert variant="info">
        <p>{t(noticeKey(session, ownSeats.length > 0))}</p>
        <CountryVoter session={session} />
      </Alert>
      {ownSeats.length > 0 && <SeatList seats={ownSeats} />}
      {session.ballots.map((ballot) => (
        <Card key={ballot.id} className="p-5">
          <h2 className="text-base font-semibold whitespace-pre-wrap text-foreground">
            {ballot.text}
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground">
            {ballot.options.map((option) => (
              <li key={option.id}>{option.label}</li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function noticeKey(session: VotingSessionDto, hasSeat: boolean): string {
  if (session.status === 'OPEN') return 'voting.notice.noSeat';
  if (session.status === 'ENDED') return 'voting.notice.ended';
  if (session.type === 'IMMEDIATE') return 'voting.notice.immediate';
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
      {t(type === 'ROLL_CALL' ? 'voting.countryVoter.checksIn' : 'voting.countryVoter.votes', {
        name,
        seat,
      })}
    </p>
  );
}

function SeatList({ seats }: { seats: VotingTicketDto[] }) {
  const { t } = useTranslation();
  return (
    <div className="text-sm">
      <p className="font-medium text-foreground">{t('voting.yourSeats')}</p>
      <ul className="list-disc pl-5 text-foreground">
        {seats.map((seat) => (
          <li key={seat.id}>{seat.label}</li>
        ))}
      </ul>
    </div>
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

  return (
    <div className="space-y-5">
      {seats.length === 1 ? (
        <p className="text-base font-semibold break-words">
          {t('voting.votingAs', { seat: selected.label })}
          {session.isWeighted && ` · ${t('voting.weight', { count: selected.weight })}`}
        </p>
      ) : (
        <section aria-labelledby="seat-heading">
          <h2 id="seat-heading" className="text-sm font-medium text-muted-foreground">
            {t('voting.chooseSeat')}
          </h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {seats.map((seat) => (
              <button
                key={seat.id}
                type="button"
                aria-pressed={seat.id === selected.id}
                // Stay on this seat after voting, so its receipt remains visible.
                onClick={() => setSelectedId(seat.id)}
                className={cn(
                  'flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg border px-4 py-2 text-left text-base',
                  seat.id === selected.id
                    ? 'border-primary bg-background font-semibold ring-1 ring-primary'
                    : 'border-border bg-background hover:bg-surface',
                )}
              >
                <span className="min-w-0 break-words">{seat.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {votedAt(seat)
                    ? t('voting.ticketStatus.VOTED')
                    : session.isWeighted && t('voting.weight', { count: seat.weight })}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {receipt ? (
        <VoteReceipt title={t('voting.recorded')} votedAt={receipt} timeZone={session.timezone} />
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
      {session.type === 'FORM_PUBLIC' && !receipt && (
        <p className="text-sm text-muted-foreground">{t('voting.publicVoteNotice')}</p>
      )}
    </div>
  );
}

function Results({ id }: { id: string }) {
  const errorMessage = useErrorMessage();
  const query = useVotingResults(id, true);
  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (!query.data) return <Alert variant="error">{errorMessage(query.error)}</Alert>;
  return <ResultsView results={query.data} />;
}
