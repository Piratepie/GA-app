import { useTranslation } from 'react-i18next';
import { BackLink } from '@/components/layout/BackLink';
import { Alert } from '@/components/ui/alert';
import { Field } from '@/components/ui/field';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { ARTICLES_PER_PAGE, ArticleGrid } from './ArticleGrid';
import { useArticles } from './api';

const NO_FILTER = { search: '', eventId: '', year: '', page: '1' };

/** Finds any article, also older ones. The news screen itself only shows the latest. */
export function NewsSearchPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [filter, setFilter] = useUrlFilter(NO_FILTER);
  const search = useDebounced(filter.search.trim());
  const { data, error, isLoading } = useArticles({
    ...filter,
    search,
    pageSize: ARTICLES_PER_PAGE,
  });
  const narrow = (patch: Partial<typeof filter>) => setFilter({ ...patch, page: '1' });

  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/news">{t('news.title')}</BackLink>
        <h1 className="text-2xl font-bold tracking-tight">{t('news.searchAll')}</h1>
      </div>
      <FilterPanel
        className="lg:grid-cols-3"
        activeCount={[filter.eventId, filter.year].filter(Boolean).length}
        search={
          <Field id="news-search" label={t('common.search')}>
            <Input
              id="news-search"
              type="search"
              value={filter.search}
              onChange={(event) => narrow({ search: event.target.value })}
            />
          </Field>
        }
      >
        <Field id="news-event" label={t('dashboard.event')}>
          <Select
            id="news-event"
            value={filter.eventId}
            onChange={(event) => narrow({ eventId: event.target.value })}
          >
            <option value="">{t('news.allEvents')}</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="news-year" label={t('news.period')}>
          <Select
            id="news-year"
            value={filter.year}
            onChange={(event) => narrow({ year: event.target.value })}
          >
            <option value="">{t('news.current')}</option>
            {data?.years.map((year) => (
              <option key={year} value={year}>
                {t('news.allOfYear', { year })}
              </option>
            ))}
          </Select>
        </Field>
      </FilterPanel>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {isLoading && <Skeleton className="h-64 w-full" />}
      {data && <ArticleGrid articles={data.communications} emptyText={t('common.noResults')} />}
      {data && (
        <Pagination meta={data} onPageChange={(page) => setFilter({ page: String(page) })} />
      )}
    </div>
  );
}
