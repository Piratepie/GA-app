import { TopicSortSchema, TopicTypeSchema } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { BackLink } from '@/components/layout/BackLink';
import { Alert } from '@/components/ui/alert';
import { Field } from '@/components/ui/field';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useTopics } from './api';
import { TopicRows } from './components/TopicRows';

/** Finds any topic, also of earlier assemblies. The topics screen itself only shows the current one. */
export function TopicSearchPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const categories = useCategoryOptions();
  const [filter, setFilter] = useUrlFilter({
    search: '',
    type: '',
    categoryId: '',
    eventId: '',
    archived: '',
    sort: 'newest',
    page: '1',
  });
  const search = useDebounced(filter.search.trim());
  const topics = useTopics({ ...filter, search });
  const change = (patch: Partial<typeof filter>) => setFilter({ page: '1', ...patch });

  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/topics">{t('topics.back')}</BackLink>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('topics.searchAll')}
        </h1>
      </div>

      <FilterPanel
        className="lg:grid-cols-3"
        activeCount={
          [filter.type, filter.eventId, filter.categoryId, filter.archived].filter(Boolean).length
        }
        search={
          <Field id="topics-search" label={t('common.search')}>
            <Input
              id="topics-search"
              type="search"
              value={filter.search}
              onChange={(event) => change({ search: event.target.value })}
            />
          </Field>
        }
      >
        <Field id="topics-type" label={t('topics.form.type')}>
          <Select
            id="topics-type"
            value={filter.type}
            onChange={(event) => change({ type: event.target.value })}
          >
            <option value="">{t('topics.filters.allTypes')}</option>
            {TopicTypeSchema.options.map((type) => (
              <option key={type} value={type}>
                {t(`topics.types.${type}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="topics-event" label={t('topics.filters.event')}>
          <Select
            id="topics-event"
            value={filter.eventId}
            onChange={(event) => change({ eventId: event.target.value })}
          >
            <option value="">{t('topics.filters.allEvents')}</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="topics-category" label={t('topics.filters.category')}>
          <Select
            id="topics-category"
            value={filter.categoryId}
            onChange={(event) => change({ categoryId: event.target.value })}
          >
            <option value="">{t('topics.filters.allCategories')}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="topics-sort" label={t('topics.filters.sort')}>
          <Select
            id="topics-sort"
            value={filter.sort}
            onChange={(event) => change({ sort: event.target.value })}
          >
            {TopicSortSchema.options.map((sort) => (
              <option key={sort} value={sort}>
                {t(`topics.sort.${sort}`)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex min-h-11 items-center gap-2 self-end">
          <Switch
            id="topics-archived"
            checked={filter.archived === 'true'}
            onCheckedChange={(archived) => change({ archived: archived ? 'true' : '' })}
          />
          <Label htmlFor="topics-archived">{t('common.showArchived')}</Label>
        </div>
      </FilterPanel>

      {topics.isLoading && <Skeleton className="h-48 w-full" />}
      {topics.error && <Alert variant="error">{errorMessage(topics.error)}</Alert>}
      {topics.data?.topics.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">{t('common.noResults')}</p>
      )}
      {topics.data && <TopicRows topics={topics.data.topics} />}
      {topics.data && (
        <Pagination meta={topics.data} onPageChange={(page) => change({ page: String(page) })} />
      )}
    </div>
  );
}
