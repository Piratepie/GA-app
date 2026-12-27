import { SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useVotingSessions } from './api';
import { SessionList } from './VotingListPage';

/** Finds any vote, also of earlier assemblies. The voting screen itself only shows the current one. */
export function VotingSearchPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [filter, setFilter] = useUrlFilter({ search: '', eventId: '', archived: '' });
  const sessions = useVotingSessions({
    archived: filter.archived === 'true',
    eventId: filter.eventId,
  });
  const search = filter.search.trim().toLowerCase();
  const matching = sessions.data?.sessions.filter((session) =>
    session.name.toLowerCase().includes(search),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('voting.searchAll')}
        back={{ to: '/voting', label: t('voting.title') }}
      />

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
      {matching?.length === 0 && <EmptyState icon={SearchX}>{t('common.noResults')}</EmptyState>}
      {matching && <SessionList sessions={matching} />}
    </div>
  );
}
