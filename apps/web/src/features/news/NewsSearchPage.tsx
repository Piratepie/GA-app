import { useTranslation } from 'react-i18next';
import { SearchPage } from '@/components/layout/SearchPage';
import { SelectField } from '@/components/ui/fields';
import { useDebounced } from '@/lib/useDebounced';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { Articles } from './Articles';
import { useArticles } from './queries';

const ARTICLES_PER_PAGE = '12';
const NO_FILTER = { search: '', eventId: '', year: '', page: '1' };

/** Finds any article, also older ones. The news screen itself only shows the latest. */
export function NewsSearchPage() {
  const { t } = useTranslation();
  const events = useEventOptions();
  const [filter, change] = useUrlFilter(NO_FILTER);
  const search = useDebounced(filter.search.trim());
  const { data, error } = useArticles({ ...filter, search, pageSize: ARTICLES_PER_PAGE });

  return (
    <SearchPage
      id="news"
      title={t('news.searchAll')}
      back={{ to: '/news', label: t('news.title') }}
      search={filter.search}
      onSearch={(value) => change({ search: value })}
      activeFilters={[filter.eventId, filter.year]}
      filters={
        <>
          <SelectField
            id="news-event"
            label={t('dashboard.event')}
            value={filter.eventId}
            options={[{ id: '', name: t('news.allEvents') }, ...events]}
            onChange={(eventId) => change({ eventId })}
          />
          <SelectField
            id="news-year"
            label={t('news.period')}
            value={filter.year}
            options={[
              { id: '', name: t('news.current') },
              ...(data?.years ?? []).map((year) => ({
                id: String(year),
                name: t('news.allOfYear', { year }),
              })),
            ]}
            onChange={(year) => change({ year })}
          />
        </>
      }
      error={error}
      results={
        data &&
        (data.communications.length > 0 ? <Articles articles={data.communications} /> : null)
      }
      meta={data}
      onPageChange={(page) => change({ page })}
    />
  );
}
