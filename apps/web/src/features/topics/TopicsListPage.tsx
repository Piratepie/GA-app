import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionBar } from '@/components/ui/action-bar';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { FilterBar, RowsSkeleton } from '@/components/ui/rows';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/lib/AuthContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { TopicRows } from './components/TopicRows';
import { isOpenOrPlanned, shownTopics, type TopicSort } from './domain/topic';
import { useTopics } from './queries';

const PAGE_SIZE = 25;

/**
 * The topics of the current assembly, and those of anything else, such as a consultation, that
 * are open or will open. The rest is on the search page.
 */
export function TopicsListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState({ name: '', categoryId: '', state: '' });
  const [sort, setSort] = useState<TopicSort | null>(null);
  const [page, setPage] = useState(1);
  const { event, isLoading, error } = useCurrentEvent();
  const ofEvent = useTopics({ search: '', eventId: event?.id, pageSize: 100 }, event !== undefined);
  const ofAll = useTopics({ search: '', pageSize: 100 });

  // Links from when the filters were on this page
  if (params.size > 0) return <Navigate to={`/topics/search?${params}`} replace />;

  const all = [
    ...(event ? (ofEvent.data?.topics ?? []) : []),
    ...(ofAll.data?.topics ?? []).filter(
      (topic) => topic.eventId !== event?.id && isOpenOrPlanned(topic),
    ),
  ];
  const isWaiting = isLoading || ofEvent.isLoading || ofAll.isLoading;
  const categories = new Map(all.map(({ categoryId, category }) => [categoryId, category.name]));
  const shown = shownTopics(all, { ...filter, sort });
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  // A filter can leave fewer pages than the one people were on.
  const shownPage = Math.min(page, totalPages);
  const problem = error ?? ofEvent.error ?? ofAll.error;

  return (
    <Page>
      <PageHeader
        title={t('topics.title')}
        intro={event?.name}
        actions={
          <ActionBar
            label={t('topics.title')}
            align="end"
            more={[
              { label: t('topics.searchAll'), to: '/topics/search' },
              { label: t('topics.overview.title'), to: '/topics/overview' },
              can('categories.manage') && {
                label: t('configurations.sections.categories.title'),
                to: '/configurations/categories',
              },
            ]}
          >
            {can('topics.manage') && (
              <HeaderLink to="/topics/new" icon={Plus} label={t('topics.new')} opensEditor />
            )}
          </ActionBar>
        }
      />

      {isWaiting && <RowsSkeleton />}
      <ErrorAlert error={problem} />
      {!isWaiting && !problem && all.length === 0 && <EmptyState>{t('topics.empty')}</EmptyState>}
      {!isWaiting && all.length > 0 && (
        <div>
          <FilterBar>
            <Input
              type="search"
              aria-label={t('topics.filters.name')}
              placeholder={t('topics.filters.name')}
              value={filter.name}
              onChange={(event) => setFilter({ ...filter, name: event.target.value })}
            />
            <Select
              aria-label={t('topics.filters.category')}
              value={filter.categoryId}
              onChange={(event) => setFilter({ ...filter, categoryId: event.target.value })}
            >
              <option value="">{t('topics.filters.allCategories')}</option>
              {[...categories].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t('topics.columns.status')}
              value={filter.state}
              onChange={(event) => setFilter({ ...filter, state: event.target.value })}
            >
              <option value="">{t('topics.filters.allStates')}</option>
              <option value="open">{t('topics.status.open')}</option>
              <option value="other">{t('topics.filters.notOpen')}</option>
            </Select>
          </FilterBar>
          {shown.length > 0 ? (
            <>
              <TopicRows
                topics={shown.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE)}
                currentEventId={event?.id}
                sort={sort}
                onSort={setSort}
              />
              <div className="-mx-3 flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 pt-3">
                <p role="status" className="text-sm text-muted-foreground tabular-nums">
                  {t('topics.shown', { count: all.length, shown: shown.length })}
                </p>
                <Pagination
                  meta={{ page: shownPage, pageSize: PAGE_SIZE, total: shown.length, totalPages }}
                  onPageChange={setPage}
                />
              </div>
            </>
          ) : (
            <p role="status" className="py-8 text-center text-muted-foreground">
              {t('common.noResults')}
            </p>
          )}
        </div>
      )}
    </Page>
  );
}
