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
import { FilterBar } from '@/components/ui/rows';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { TopicRows } from './components/TopicRows';
import { shownTopics } from './domain/topic';
import { useTopics } from './queries';

/** Only what matters for the current assembly. Everything else is on the search page. */
export function TopicsListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState({ name: '', categoryId: '', state: '' });
  const { event, isLoading, error } = useCurrentEvent();
  const topics = useTopics({ search: '', eventId: event?.id, pageSize: 100 }, event !== undefined);

  // Links from when the filters were on this page
  if (params.size > 0) return <Navigate to={`/topics/search?${params}`} replace />;

  const all = topics.data?.topics ?? [];
  const categories = new Map(all.map(({ categoryId, category }) => [categoryId, category.name]));
  const shown = shownTopics(all, filter);
  const problem = error ?? topics.error;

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

      {(isLoading || topics.isLoading) && <Skeleton className="h-48 w-full" />}
      <ErrorAlert error={problem} />
      {!isLoading && !problem && (!event || topics.data?.topics.length === 0) && (
        <EmptyState>{t('topics.empty')}</EmptyState>
      )}
      {all.length > 0 && (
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
            <TopicRows topics={shown} showEvent={false} />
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
