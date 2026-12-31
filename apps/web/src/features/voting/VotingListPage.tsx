import { type VotingSessionSummaryDto, VotingSessionTypeSchema } from '@ga-app/shared';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { FilterBar, RowsSkeleton } from '@/components/ui/rows';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/lib/AuthContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { SessionRows } from './components/SessionRows';
import { mattersNow } from './domain/mattersNow';
import { shownSessions } from './domain/sessionOrder';
import { SessionFormDialog } from './manage/SessionFormDialog';
import { useCreateSession, useVotingSessions } from './queries';

/** With fewer votes than this, looking is faster than filtering. */
const FILTER_FROM = 9;

/** Only what matters for the current assembly. Everything else is on the search page. */
export function VotingListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const navigate = useNavigate();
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
    <Page>
      <PageHeader
        title={t('voting.title')}
        intro={event?.name}
        actions={
          <ActionBar
            label={t('voting.title')}
            align="end"
            more={[
              { label: t('delegations.title'), to: '/voting/delegates' },
              { label: t('voting.weights.title'), to: '/voting/weights' },
            ]}
          >
            {can('voting.create') && (
              <Button onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden="true" />
                {t('voting.newSession')}
              </Button>
            )}
            <HeaderLink
              to="/voting/search"
              icon={Search}
              label={t('voting.searchAll')}
              variant="outline"
            />
          </ActionBar>
        }
      />

      {!sessions && !all.error && <RowsSkeleton />}
      <ErrorAlert error={problem} />
      {sessions?.length === 0 && <EmptyState>{t('voting.empty')}</EmptyState>}
      {sessions && sessions.length > 0 && <Votes sessions={sessions} />}

      {creating && (
        <SessionFormDialog
          onClose={() => setCreating(false)}
          onSave={async (input) => {
            const created = await createSession.mutateAsync(input);
            navigate(`/voting/${created.id}/manage`);
          }}
        />
      )}
    </Page>
  );
}

/** Every vote on a line. With many of them, fields to filter them stand above. */
function Votes({ sessions }: { sessions: VotingSessionSummaryDto[] }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState({ name: '', type: '' });
  const shown = shownSessions(sessions, filter);
  return (
    <>
      {sessions.length >= FILTER_FROM && (
        <FilterBar>
          <Input
            type="search"
            aria-label={t('voting.filters.name')}
            placeholder={t('voting.filters.name')}
            value={filter.name}
            onChange={(event) => setFilter({ ...filter, name: event.target.value })}
          />
          <Select
            aria-label={t('voting.columns.type')}
            className="max-sm:col-span-2"
            value={filter.type}
            onChange={(event) => setFilter({ ...filter, type: event.target.value })}
          >
            <option value="">{t('voting.filters.allTypes')}</option>
            {VotingSessionTypeSchema.options.map((type) => (
              <option key={type} value={type}>
                {t(`voting.types.${type}`)}
              </option>
            ))}
          </Select>
        </FilterBar>
      )}
      {shown.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('common.noResults')}
        </p>
      )}
      <SessionRows sessions={shown} />
    </>
  );
}
