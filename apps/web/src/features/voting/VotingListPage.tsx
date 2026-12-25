import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useCreateSession, usePendingVotes, useVotingSessions } from './api';
import { SessionStatusBadge } from './components/SessionBadges';
import { SessionFormDialog } from './manage/SessionFormDialog';
import { mattersNow } from './mattersNow';

/** Only what matters for the current assembly. Everything else is on the search page. */
export function VotingListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const createSession = useCreateSession();

  const { event, isLoading, error } = useCurrentEvent();
  const all = useVotingSessions({ archived: false, eventId: '' });

  // Links from when the filters were on this page
  if (params.size > 0) return <Navigate to={`/voting/search?${params}`} replace />;

  // Without the event we cannot choose, and hiding a vote is worse than showing one too many
  const sessions = isLoading
    ? undefined
    : all.data?.sessions.filter((session) => mattersNow(session, event?.id));
  const problem = all.error ?? error;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('voting.title')}</h1>
          {event && <p className="text-sm text-muted-foreground">{event.name}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/voting/delegates" className={buttonVariants({ variant: 'outline' })}>
            {t('delegations.title')}
          </Link>
          <Link to="/voting/weights" className={buttonVariants({ variant: 'outline' })}>
            {t('voting.weights.title')}
          </Link>
          {can('voting.create') && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('voting.newSession')}
            </Button>
          )}
        </div>
      </div>

      {!sessions && !all.error && <Skeleton className="h-48 w-full" />}
      {problem && <Alert variant="error">{errorMessage(problem)}</Alert>}
      {sessions?.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">{t('voting.empty')}</p>
      )}
      {sessions && <SessionList sessions={sessions} />}

      <Link to="/voting/search" className={buttonVariants({ variant: 'outline' })}>
        <Search className="h-4 w-4" aria-hidden="true" />
        {t('voting.searchAll')}
      </Link>

      {creating && (
        <SessionFormDialog
          onClose={() => setCreating(false)}
          onSave={async (input) => {
            const created = await createSession.mutateAsync(input);
            navigate(`/voting/${created.id}/manage`);
          }}
        />
      )}
    </div>
  );
}

export function SessionList({ sessions }: { sessions: VotingSessionSummaryDto[] }) {
  const pending = usePendingVotes();
  const pendingIds = new Set(pending.data?.sessions.map((session) => session.sessionId));
  // What is open now comes first: that is what people open this page for during a plenary.
  const openFirst = [
    ...sessions.filter((session) => session.status === 'OPEN'),
    ...sessions.filter((session) => session.status !== 'OPEN'),
  ];
  return (
    <EntryList>
      {openFirst.map((session) => (
        <li key={session.id}>
          <SessionRow session={session} isPending={pendingIds.has(session.id)} />
        </li>
      ))}
    </EntryList>
  );
}

function SessionRow({
  session,
  isPending,
}: {
  session: VotingSessionSummaryDto;
  isPending: boolean;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <EntryRow
      title={session.name}
      to={`/voting/${session.id}`}
      badges={<SessionStatusBadge status={session.status} />}
      facts={[
        t(`voting.types.${session.type}`),
        session.status === 'OPEN' &&
          session.endsAt &&
          t('voting.closesAt', { time: formatDateTime(session.endsAt, session.timezone) }),
        session.plannedOpening &&
          t('voting.opensAt', {
            time: formatDateTime(session.plannedOpening.startsAt, config.timezone),
          }),
      ]}
      actions={
        (session.canManage || isPending) && (
          <>
            {session.canManage && (
              <Link
                to={`/voting/${session.id}/manage`}
                aria-label={`${t('voting.manage.open')}: ${session.name}`}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('voting.manage.open')}
              </Link>
            )}
            {isPending && (
              <Link
                to={`/voting/${session.id}`}
                aria-label={`${t('voting.voteNow')}: ${session.name}`}
                className={buttonVariants()}
              >
                {t('voting.voteNow')}
              </Link>
            )}
          </>
        )
      }
    />
  );
}
