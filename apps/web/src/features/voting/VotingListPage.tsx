import type { VotingSessionSummaryDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useCreateSession, usePendingVotes, useVotingSessions } from './api';
import { SessionStatusBadge } from './components/SessionBadges';
import { SessionFormDialog } from './manage/SessionFormDialog';

export function VotingListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const [filter, setFilter] = useUrlFilter({ search: '', eventId: '', archived: '' });
  const [creating, setCreating] = useState(false);

  const events = useEventOptions();
  const sessions = useVotingSessions({
    archived: filter.archived === 'true',
    eventId: filter.eventId,
  });
  const search = filter.search.trim().toLowerCase();
  const matching = sessions.data?.sessions.filter((session) =>
    session.name.toLowerCase().includes(search),
  );
  // What is open now comes first: that is what people open this page for during a plenary.
  const shown = matching && [
    ...matching.filter((session) => session.status === 'OPEN'),
    ...matching.filter((session) => session.status !== 'OPEN'),
  ];
  const pending = usePendingVotes();
  const createSession = useCreateSession();
  const pendingIds = new Set(pending.data?.sessions.map((session) => session.sessionId));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('voting.title')}</h1>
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

      <FilterPanel
        className="lg:grid-cols-3"
        activeCount={[filter.eventId, filter.archived].filter(Boolean).length}
        search={
          <div className="w-full space-y-1.5">
            <Label htmlFor="voting-search">{t('common.search')}</Label>
            <Input
              id="voting-search"
              type="search"
              value={filter.search}
              onChange={(event) => setFilter({ search: event.target.value })}
            />
          </div>
        }
      >
        <div className="w-full space-y-1.5">
          <Label htmlFor="voting-event-filter">{t('voting.eventFilter')}</Label>
          <Select
            id="voting-event-filter"
            value={filter.eventId}
            onChange={(event) => setFilter({ eventId: event.target.value })}
          >
            <option value="">{t('voting.allEvents')}</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex min-h-11 items-center gap-2 self-end">
          <Switch
            id="voting-archived"
            checked={filter.archived === 'true'}
            onCheckedChange={(archived) => setFilter({ archived: archived ? 'true' : '' })}
          />
          <Label htmlFor="voting-archived">{t('common.showArchived')}</Label>
        </div>
      </FilterPanel>

      {sessions.isLoading && <Skeleton className="h-48 w-full" />}
      {sessions.error && <Alert variant="error">{errorMessage(sessions.error)}</Alert>}
      {shown?.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {t(search ? 'common.noResults' : 'voting.empty')}
        </p>
      )}
      <EntryList>
        {shown?.map((session) => (
          <li key={session.id}>
            <SessionRow session={session} isPending={pendingIds.has(session.id)} />
          </li>
        ))}
      </EntryList>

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
