import { TopicSortSchema, TopicTypeSchema } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { SearchPage } from '@/components/layout/SearchPage';
import { SelectField, SwitchField, toOptions } from '@/components/ui/fields';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useDebounced } from '@/lib/useDebounced';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { TopicRows } from './components/TopicRows';
import { useTopics } from './queries';

/** Finds any topic, also of earlier assemblies. The topics screen itself only shows the current one. */
export function TopicSearchPage() {
  const { t } = useTranslation();
  const events = useEventOptions();
  const categories = useCategoryOptions();
  const [filter, change] = useUrlFilter({
    search: '',
    type: '',
    categoryId: '',
    eventId: '',
    archived: '',
    sort: 'newest',
    page: '1',
  });
  const search = useDebounced(filter.search.trim());
  const { data, error } = useTopics({ ...filter, search });

  return (
    <SearchPage
      id="topics"
      title={t('topics.searchAll')}
      back={{ to: '/topics', label: t('topics.back') }}
      search={filter.search}
      onSearch={(value) => change({ search: value })}
      activeFilters={[
        filter.type,
        filter.eventId,
        filter.categoryId,
        filter.archived,
        filter.sort !== 'newest',
      ]}
      filters={
        <>
          <SelectField
            id="topics-type"
            label={t('topics.form.type')}
            value={filter.type}
            options={[
              { id: '', name: t('topics.filters.allTypes') },
              ...toOptions(TopicTypeSchema.options, (type) => t(`topics.types.${type}`)),
            ]}
            onChange={(type) => change({ type })}
          />
          <SelectField
            id="topics-event"
            label={t('topics.filters.event')}
            value={filter.eventId}
            options={[{ id: '', name: t('topics.filters.allEvents') }, ...events]}
            onChange={(eventId) => change({ eventId })}
          />
          <SelectField
            id="topics-category"
            label={t('topics.filters.category')}
            value={filter.categoryId}
            options={[{ id: '', name: t('topics.filters.allCategories') }, ...categories]}
            onChange={(categoryId) => change({ categoryId })}
          />
          <SelectField
            id="topics-sort"
            label={t('topics.filters.sort')}
            value={filter.sort}
            options={toOptions<string>(TopicSortSchema.options, (sort) => t(`topics.sort.${sort}`))}
            onChange={(sort) => change({ sort })}
          />
          <SwitchField
            id="topics-archived"
            className="self-end"
            label={t('common.showArchived')}
            checked={filter.archived === 'true'}
            onCheckedChange={(archived) => change({ archived: archived ? 'true' : '' })}
          />
        </>
      }
      error={error}
      results={data && (data.topics.length > 0 ? <TopicRows topics={data.topics} /> : null)}
      meta={data}
      onPageChange={(page) => change({ page })}
    />
  );
}
