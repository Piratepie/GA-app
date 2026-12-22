import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useCreateSession, usePendingVotes, useVotingSessions } from './api';
import { SessionStatusBadge, SessionTypeBadge } from './components/SessionBadges';
import { SessionFormDialog } from './manage/SessionFormDialog';

export function VotingListPage() {
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const [archived, setArchived] = useState(false);
  const [eventId, setEventId] = useState('');
  const [creating, setCreating] = useState(false);

  const events = useEventOptions();
  const sessions = useVotingSessions({ archived, eventId });
  const pending = usePendingVotes();
  const createSession = useCreateSession();
  const pendingIds = new Set(pending.data?.sessions.map((session) => session.sessionId));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('voting.title')}</h1>
        {isAdmin && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('voting.newSession')}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-full space-y-1.5 sm:w-64">
          <Label htmlFor="voting-event-filter">{t('voting.eventFilter')}</Label>
          <Select
            id="voting-event-filter"
            value={eventId}
            onChange={(event) => setEventId(event.target.value)}
          >
            <option value="">{t('voting.allEvents')}</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex min-h-11 items-center gap-2">
          <Switch id="voting-archived" checked={archived} onCheckedChange={setArchived} />
          <Label htmlFor="voting-archived">{t('common.showArchived')}</Label>
        </div>
      </div>

      {sessions.isLoading && <Skeleton className="h-48 w-full" />}
      {sessions.error && <Alert variant="error">{errorMessage(sessions.error)}</Alert>}
      {sessions.data?.sessions.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">{t('voting.empty')}</p>
      )}
      <ul className="grid gap-3">
        {sessions.data?.sessions.map((session) => (
          <li key={session.id}>
            <SessionCard session={session} isPending={pendingIds.has(session.id)} />
          </li>
        ))}
      </ul>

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

function SessionCard({
  session,
  isPending,
}: {
  session: VotingSessionSummaryDto;
  isPending: boolean;
}) {
  const { t } = useTranslation();
  const openLabel = isPending ? t('voting.voteNow') : t('voting.open');
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <SessionStatusBadge status={session.status} />
          <SessionTypeBadge type={session.type} />
        </div>
        <h2 className="font-semibold break-words text-foreground">{session.name}</h2>
        {session.status === 'OPEN' && session.endsAt && (
          <p className="text-sm text-muted-foreground">
            {t('voting.closesAt', { time: formatDateTime(session.endsAt, session.timezone) })}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {session.canManage && (
          <Link
            to={`/voting/${session.id}/manage`}
            aria-label={`${t('voting.manage.open')}: ${session.name}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('voting.manage.open')}
          </Link>
        )}
        <Link
          to={`/voting/${session.id}`}
          aria-label={`${openLabel}: ${session.name}`}
          className={buttonVariants({ variant: isPending ? 'default' : 'outline' })}
        >
          {openLabel}
        </Link>
      </div>
    </Card>
  );
}
