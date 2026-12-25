import { BookOpenText, Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useTopics } from './api';
import { TopicRows } from './components/TopicRows';
import { isTopicOpen } from './components/TopicStatusBadge';

/** Only what matters for the current assembly. Everything else is on the search page. */
export function TopicsListPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const { event, isLoading, error } = useCurrentEvent();
  const topics = useTopics({ search: '', eventId: event?.id, pageSize: 100 }, event !== undefined);

  // Links from when the filters were on this page
  if (params.size > 0) return <Navigate to={`/topics/search?${params}`} replace />;

  const all = topics.data?.topics ?? [];
  const openFirst = [...all.filter(isTopicOpen), ...all.filter((topic) => !isTopicOpen(topic))];
  const problem = error ?? topics.error;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('topics.title')}</h1>
          {event && <p className="text-sm text-muted-foreground">{event.name}</p>}
        </div>
        {can('topics.manage') && (
          <Link to="/topics/new" className={buttonVariants()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('topics.new')}
          </Link>
        )}
      </div>

      {(isLoading || topics.isLoading) && <Skeleton className="h-48 w-full" />}
      {problem && <Alert variant="error">{errorMessage(problem)}</Alert>}
      {!isLoading && !problem && (!event || topics.data?.topics.length === 0) && (
        <p className="py-10 text-center text-sm text-muted-foreground">{t('topics.empty')}</p>
      )}
      <TopicRows topics={openFirst} showEvent={false} />

      <div className="flex flex-wrap gap-2">
        <Link to="/topics/search" className={buttonVariants({ variant: 'outline' })}>
          <Search className="h-4 w-4" aria-hidden="true" />
          {t('topics.searchAll')}
        </Link>
        <Link to="/topics/overview" className={buttonVariants({ variant: 'outline' })}>
          <BookOpenText className="h-4 w-4" aria-hidden="true" />
          {t('topics.overview.title')}
        </Link>
      </div>
    </div>
  );
}
