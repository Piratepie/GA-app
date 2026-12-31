import { type GuestVotingSessionDto, VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { CoverBand } from '@/components/layout/CoverBand';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { formatShare } from '@/lib/formatShare';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { BallotForm } from './components/BallotForm';
import { SeatLine } from './components/SeatLine';
import { VoteHeader } from './components/VoteHeader';
import { VoteReceipt } from './components/VoteReceipt';
import { isOver } from './domain/session';
import { useGuestSession, useSubmitGuestVote } from './queries';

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
    <div className="min-h-screen bg-background">
      <CoverBand />
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-8">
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
        isSecret={session.type === VotingSessionType.FORM_SECRET}
      />
    );
  } else if (session.votedAt) {
    body = (
      <VoteReceipt
        title={t('voting.guest.alreadyVoted')}
        votedAt={session.votedAt}
        timeZone={session.timezone}
        isSecret={session.type === VotingSessionType.FORM_SECRET}
      />
    );
  } else if (session.blockedBy && !isOver(session)) {
    body = (
      <Alert variant="warning">{t('voting.blocked.notice', { seats: session.seatLabel })}</Alert>
    );
  } else if (session.status === VotingSessionStatus.OPEN) {
    body = (
      <BallotForm
        ballots={session.ballots}
        seatLabel={session.seatLabel}
        onSubmit={(input) => submitVote.mutateAsync(input)}
      />
    );
  } else {
    body = (
      <Alert variant="info">
        {t(isOver(session) ? 'voting.notice.ended' : 'voting.notice.notStarted')}
      </Alert>
    );
  }

  return (
    <>
      <VoteHeader session={{ ...session, plannedOpening: null }} />
      {session.description && (
        <p className="max-w-prose wrap-anywhere whitespace-pre-wrap">{session.description}</p>
      )}
      <SeatLine
        label={session.seatLabel}
        share={session.isWeighted ? formatShare(session.weight, session.totalWeight) : null}
      />
      {body}
    </>
  );
}
