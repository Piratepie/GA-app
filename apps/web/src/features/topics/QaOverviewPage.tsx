import { formatUserOrigin, type UserSummaryDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionBar } from '@/components/ui/action-bar';
import { SelectField, SwitchField, toOptions } from '@/components/ui/fields';
import { FilterPanel } from '@/components/ui/filter-panel';
import { NotLoaded } from '@/components/ui/not-loaded';
import { formatDateTime } from '@/lib/dates';
import { downloadText } from '@/lib/downloadText';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { filterOverview } from './domain/filterOverview';
import { overviewMarkdown } from './domain/overviewMarkdown';
import { QaOverviewContents, TopicSection } from './QaOverviewContents';
import { useQaOverview } from './queries';

const STATUSES = ['answered', 'open'] as const;

const NO_FILTER = {
  search: '',
  eventId: '',
  categoryId: '',
  status: '',
  archived: '',
};

type Filter = typeof NO_FILTER;

/** Every question with its answers on one page, to read, search, print or save as PDF. */
export function QaOverviewPage() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [filter, change] = useUrlFilter(NO_FILTER);
  const overview = useQaOverview({ eventId: filter.eventId, archived: filter.archived });
  const topics = filterOverview(overview.data?.topics ?? [], filter);
  const questions = topics.flatMap((topic) => topic.questions);

  const title = t('topics.overview.title');

  const time = (date: string) => formatDateTime(date, config.timezone);
  const summary = [
    t('topics.overview.count', {
      questions: t('topics.questionCount', { count: questions.length }),
      topics: t('topics.overview.topicCount', { count: topics.length }),
      answered: questions.filter((question) => question.answers.length > 0).length,
    }),
    t('topics.overview.asOf', { time: time(new Date(overview.dataUpdatedAt).toISOString()) }),
  ].join(' ');
  const by = (key: 'askedBy' | 'answeredBy') => (author: UserSummaryDto | null, date: string) =>
    [
      t(`topics.overview.${key}`, {
        name: author?.name ?? t('topics.live.anonymousAuthor'),
      }),
      author && formatUserOrigin(author, config.usersOriginDisplay),
      time(date),
    ]
      .filter(Boolean)
      .join(', ');
  const download = () =>
    downloadText(
      `${title}.md`,
      overviewMarkdown(topics, {
        title,
        summary,
        unanswered: t('topics.overview.unanswered'),
        askedBy: by('askedBy'),
        answeredBy: by('answeredBy'),
      }),
    );

  return (
    <Page>
      <PageHeader
        title={title}
        back={{ to: '/topics', label: t('topics.back') }}
        actions={
          questions.length > 0 && (
            <ActionBar
              label={title}
              more={[
                { label: t('topics.overview.print'), onSelect: () => window.print() },
                { label: t('topics.overview.markdown'), onSelect: download },
              ]}
            />
          )
        }
      />

      <div className="print:hidden">
        <OverviewFilters filter={filter} change={change} />
      </div>

      {!overview.data && <NotLoaded error={overview.error} className="h-64" />}
      {overview.data && (
        <p role="status" className="text-sm text-muted-foreground">
          {questions.length === 0 ? t('topics.overview.empty') : summary}
        </p>
      )}

      {topics.length > 1 && <QaOverviewContents topics={topics} />}

      {topics.map((topic) => (
        <TopicSection key={topic.id} topic={topic} />
      ))}
    </Page>
  );
}

function OverviewFilters({
  filter,
  change,
}: {
  filter: Filter;
  change: (patch: Partial<Filter>) => void;
}) {
  const { t } = useTranslation();
  const events = useEventOptions();
  const categories = useCategoryOptions();
  const { eventId, categoryId, status, archived } = filter;
  return (
    <FilterPanel
      id="overview-search"
      label={t('topics.overview.search')}
      search={filter.search}
      onSearch={(search) => change({ search })}
      active={[eventId, categoryId, status, archived]}
    >
      <SelectField
        id="overview-event"
        label={t('topics.filters.event')}
        value={eventId}
        options={[{ id: '', name: t('topics.filters.allEvents') }, ...events]}
        onChange={(chosen) => change({ eventId: chosen })}
      />
      <SelectField
        id="overview-category"
        label={t('topics.filters.category')}
        value={categoryId}
        options={[{ id: '', name: t('topics.filters.allCategories') }, ...categories]}
        onChange={(chosen) => change({ categoryId: chosen })}
      />
      <SelectField
        id="overview-status"
        label={t('topics.overview.status')}
        value={status}
        options={[
          { id: '', name: t('topics.overview.statuses.all') },
          ...toOptions(STATUSES, (option) => t(`topics.overview.statuses.${option}`)),
        ]}
        onChange={(chosen) => change({ status: chosen })}
      />
      <div className="self-end">
        <SwitchField
          id="overview-archived"
          label={t('common.showArchived')}
          checked={archived === 'true'}
          onCheckedChange={(checked) => change({ archived: checked ? 'true' : '' })}
        />
      </div>
    </FilterPanel>
  );
}
