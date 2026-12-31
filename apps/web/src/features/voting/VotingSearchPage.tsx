import { useTranslation } from 'react-i18next';
import { SearchPage } from '@/components/layout/SearchPage';
import { SelectField, SwitchField } from '@/components/ui/fields';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { SessionRows } from './components/SessionRows';
import { useVotingSessions } from './queries';

/** Finds any vote, also of earlier assemblies. The voting screen itself only shows the current one. */
export function VotingSearchPage() {
  const { t } = useTranslation();
  const events = useEventOptions();
  const [filter, setFilter] = useUrlFilter({ search: '', eventId: '', archived: '' });
  const { data, error } = useVotingSessions({
    archived: filter.archived === 'true',
    eventId: filter.eventId,
  });
  const search = filter.search.trim().toLowerCase();
  const matching = data?.sessions.filter(({ name }) => name.toLowerCase().includes(search));

  return (
    <SearchPage
      id="voting"
      title={t('voting.searchAll')}
      back={{ to: '/voting', label: t('voting.title') }}
      search={filter.search}
      onSearch={(value) => setFilter({ search: value })}
      activeFilters={[filter.eventId, filter.archived]}
      filters={
        <>
          <SelectField
            id="voting-event-filter"
            label={t('voting.eventFilter')}
            value={filter.eventId}
            options={[{ id: '', name: t('voting.allEvents') }, ...events]}
            onChange={(eventId) => setFilter({ eventId })}
          />
          <SwitchField
            id="voting-archived"
            className="self-end"
            label={t('common.showArchived')}
            checked={filter.archived === 'true'}
            onCheckedChange={(archived) => setFilter({ archived: archived ? 'true' : '' })}
          />
        </>
      }
      error={error}
      results={
        matching && (matching.length > 0 ? <SessionRows isSearch sessions={matching} /> : null)
      }
    />
  );
}
