import type { GuestVotingSessionDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { CoverBand } from '@/components/layout/CoverBand';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useGuestSession, useSubmitGuestVote } from './api';
import { BallotForm } from './components/BallotForm';
import { VoteReceipt } from './components/VoteReceipt';

/** Voting with a one-time code: no ESN account and no app navigation. */
export function GuestVotePage() {
  const { t } = useTranslation();
  const { sessionId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const code = searchParams.get('code') ?? '';
  const errorMessage = useErrorMessage();
  const query = useGuestSession(sessionId, code);

  let content: ReactNode;
  if (!code) {
    content = <Alert variant="error">{t('errors.GUEST_CODE_MISSING')}</Alert>;
  } else if (query.isLoading) {
    content = <Skeleton className="h-64 w-full" />;
  } else if (!query.data) {
    content = <Alert variant="error">{errorMessage(query.error)}</Alert>;
  } else {
    content = <GuestBallot session={query.data} code={code} />;
  }

  return <GuestLayout>{content}</GuestLayout>;
}

function GuestLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <div className="min-h-screen bg-surface">
      <CoverBand />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-8">
        <p className="text-sm font-semibold text-muted-foreground">{config.appTitle}</p>
        {children}
        {/* In a new tab, so that the guest does not lose the ballot */}
        <Link
          to="/legal"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          {t('nav.legal')}
        </Link>
      </main>
    </div>
  );
}

function GuestBallot({ session, code }: { session: GuestVotingSessionDto; code: string }) {
  const { t } = useTranslation();
  const submitVote = useSubmitGuestVote(session.sessionId, code);

  let body: ReactNode;
  if (submitVote.data) {
    body = (
      <VoteReceipt
        title={t('voting.recorded')}
        votedAt={submitVote.data.votedAt}
        timeZone={session.timezone}
      />
    );
  } else if (session.votedAt) {
    body = (
      <VoteReceipt
        title={t('voting.guest.alreadyVoted')}
        votedAt={session.votedAt}
        timeZone={session.timezone}
      />
    );
  } else if (session.status === 'OPEN') {
    body = (
      <BallotForm
        ballots={session.ballots}
        seatLabel={session.seatLabel}
        onSubmit={(input) => submitVote.mutateAsync(input)}
      />
    );
  } else {
    const isOver = session.status === 'ENDED' || session.status === 'PUBLISHED';
    body = (
      <Alert variant="info">{t(isOver ? 'voting.notice.ended' : 'voting.notice.notStarted')}</Alert>
    );
  }

  return (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight break-words text-foreground">
          {session.name}
        </h1>
        {session.description && (
          <p className="text-base whitespace-pre-wrap text-muted-foreground">
            {session.description}
          </p>
        )}
        <p className="text-sm text-foreground">
          {t('voting.guest.seat', { seat: session.seatLabel })}
          {session.isWeighted && ` · ${t('voting.weight', { count: session.weight })}`}
        </p>
        {session.status === 'OPEN' && session.endsAt && (
          <p className="text-sm font-medium text-foreground">
            {t('voting.closesAt', { time: formatDateTime(session.endsAt, session.timezone) })}
          </p>
        )}
      </header>
      {body}
    </>
  );
}
