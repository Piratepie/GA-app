import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useArticles } from './api';
import { ArticleCard } from './components';

/** One large article and four rows of two or three. */
const PAGE_SIZE = '13';
const NO_FILTER = { search: '', eventId: '', year: '', page: '1' };

export function NewsPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [filter, setFilter] = useUrlFilter(NO_FILTER);
  const search = useDebounced(filter.search);
  const { data, error, isLoading } = useArticles({ ...filter, search, pageSize: PAGE_SIZE });
  const narrow = (patch: Partial<typeof filter>) => setFilter({ ...patch, page: '1' });

  const articles = data?.communications ?? [];
  const [lead, ...rest] = articles;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t('news.title')}</h1>
        {can('news.manage') && (
          <Link to="/news/new" className={buttonVariants()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('news.new')}
          </Link>
        )}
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
      {data && !lead && <p className="py-8 text-sm text-muted-foreground">{t('news.empty')}</p>}
      {lead && <ArticleCard article={lead} isLead />}
      {rest.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((article) => (
            <li key={article.id}>
              <ArticleCard article={article} />
            </li>
          ))}
        </ul>
      )}
      {data && (
        <Pagination meta={data} onPageChange={(page) => setFilter({ page: String(page) })} />
      )}
    </div>
  );
}
