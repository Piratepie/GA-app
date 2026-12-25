import {
  formatUserOrigin,
  type QaOverviewQuestionDto,
  type QaOverviewTopicDto,
  type UserSummaryDto,
} from '@ga-app/shared';
import { Download, Printer } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { BackLink } from '@/components/layout/BackLink';
import { Alert } from '@/components/ui/alert';
import { Badge, CategoryBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { formatDateTime } from '@/lib/dates';
import { downloadText } from '@/lib/downloadText';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useQaOverview } from './api';
import { filterOverview } from './filterOverview';
import { questionLink } from './links';
import { overviewMarkdown } from './overviewMarkdown';

const STATUSES = ['answered', 'open'] as const;

/** Every written question with its answers on one page, to read, search, print or save as PDF. */
export function QaOverviewPage() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const categories = useCategoryOptions();
  const [filter, change] = useUrlFilter({
    search: '',
    eventId: '',
    categoryId: '',
    status: '',
    archived: '',
  });
  const overview = useQaOverview({ eventId: filter.eventId, archived: filter.archived });
  const topics = filterOverview(overview.data?.topics ?? [], filter);
  const questions = topics.flatMap((topic) => topic.questions);

  // Browsers suggest the title of the page as the name of the PDF.
  const title = t('topics.overview.title');
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} - ${previous}`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  const time = (date: string) => formatDateTime(date, config.timezone);
  const summary = [
    t('topics.overview.count', {
      questions: t('topics.questionCount', { count: questions.length }),
      topics: t('topics.overview.topicCount', { count: topics.length }),
      answered: questions.filter((question) => question.answers.length > 0).length,
    }),
    t('topics.overview.asOf', { time: time(new Date(overview.dataUpdatedAt).toISOString()) }),
  ].join(' ');
  const by = (key: 'askedBy' | 'answeredBy') => (author: UserSummaryDto, date: string) =>
    [
      t(`topics.overview.${key}`, { name: author.name }),
      formatUserOrigin(author, config.usersOriginDisplay),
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
    <div className="space-y-6">
      <BackLink to="/topics">{t('topics.back')}</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground">{t('topics.overview.intro')}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" disabled={questions.length === 0} onClick={download}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('topics.overview.markdown')}
          </Button>
          <Button disabled={questions.length === 0} onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t('topics.overview.print')}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground print:hidden">{t('topics.overview.printHint')}</p>

      <div className="print:hidden">
        <FilterPanel
          alwaysFolds
          className="lg:grid-cols-3"
          activeCount={
            [filter.eventId, filter.categoryId, filter.status, filter.archived].filter(Boolean)
              .length
          }
          search={
            <Field id="overview-search" label={t('topics.overview.search')}>
              <Input
                id="overview-search"
                type="search"
                value={filter.search}
                onChange={(event) => change({ search: event.target.value })}
              />
            </Field>
          }
        >
          <Field id="overview-event" label={t('topics.filters.event')}>
            <Select
              id="overview-event"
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
          <Field id="overview-category" label={t('topics.filters.category')}>
            <Select
              id="overview-category"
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
          <Field id="overview-status" label={t('topics.overview.status')}>
            <Select
              id="overview-status"
              value={filter.status}
              onChange={(event) => change({ status: event.target.value })}
            >
              <option value="">{t('topics.overview.statuses.all')}</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`topics.overview.statuses.${status}`)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex min-h-11 items-center gap-2 self-end">
            <Switch
              id="overview-archived"
              checked={filter.archived === 'true'}
              onCheckedChange={(archived) => change({ archived: archived ? 'true' : '' })}
            />
            <Label htmlFor="overview-archived">{t('common.showArchived')}</Label>
          </div>
        </FilterPanel>
      </div>

      {overview.isLoading && <Skeleton className="h-64 w-full" />}
      {overview.error && <Alert variant="error">{errorMessage(overview.error)}</Alert>}
      {overview.data && (
        <p role="status" className="text-sm text-muted-foreground">
          {questions.length === 0 ? t('topics.overview.empty') : summary}
        </p>
      )}

      {topics.length > 1 && (
        <nav aria-labelledby="overview-contents" className="print:hidden">
          <h2 id="overview-contents" className="font-semibold">
            {t('topics.overview.contents')}
          </h2>
          <ul className="sm:columns-2">
            {topics.map((topic) => (
              <li key={topic.id}>
                <a
                  href={`#topic-${topic.id}`}
                  className="inline-flex min-h-11 max-w-full items-center text-sm font-medium text-esn-cyan-text underline-offset-4 hover:underline"
                >
                  <span className="min-w-0 break-words">
                    {topic.name} ({topic.questions.length})
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {topics.map((topic) => (
        <TopicSection key={topic.id} topic={topic} />
      ))}
    </div>
  );
}

function TopicSection({ topic }: { topic: QaOverviewTopicDto }) {
  const id = `topic-${topic.id}`;
  return (
    <Card className="p-5 print:border-0 print:p-0 print:shadow-none">
      <section aria-labelledby={id} className="space-y-4">
        <div className="space-y-2 break-inside-avoid break-after-avoid">
          <div className="flex flex-wrap gap-2">
            <CategoryBadge color={topic.category.color} name={topic.category.name} />
            <Badge variant="outline">{topic.event.name}</Badge>
          </div>
          <h2 id={id} className="scroll-mt-24 text-xl font-bold tracking-tight break-words">
            <Link
              to={`/topics/${topic.id}/standard`}
              className="underline-offset-4 hover:underline"
            >
              {topic.name}
            </Link>
          </h2>
          {topic.subjects.length > 0 && (
            <p className="text-sm break-words text-muted-foreground">{topic.subjects.join(', ')}</p>
          )}
        </div>
        <ol className="divide-y divide-border">
          {topic.questions.map((question) => (
            <li key={question.id} className="space-y-3 py-5 last:pb-0">
              <QuestionWithAnswers topicId={topic.id} question={question} />
            </li>
          ))}
        </ol>
      </section>
    </Card>
  );
}

function QuestionWithAnswers({
  topicId,
  question,
}: {
  topicId: string;
  question: QaOverviewQuestionDto;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div className="space-y-1 break-after-avoid">
        <h3 className="font-semibold break-words">
          <Link
            to={questionLink(topicId, question.id)}
            className="underline-offset-4 hover:underline"
          >
            {question.summary}
          </Link>
        </h3>
        <Byline
          label={t('topics.overview.askedBy', { name: question.author.name })}
          author={question.author}
          date={question.createdAt}
          {...(question.numOfUpvotes > 0
            ? { extra: t('topics.overview.upvotes', { count: question.numOfUpvotes }) }
            : {})}
        />
      </div>
      {question.text && <LongText text={question.text} />}
      {question.answers.length === 0 && (
        <p className="text-sm text-muted-foreground italic">{t('topics.overview.unanswered')}</p>
      )}
      {question.answers.map((answer) => (
        <div key={answer.id} className="space-y-1 border-l-4 border-esn-cyan pl-4">
          <Byline
            label={t('topics.overview.answeredBy', { name: answer.author.name })}
            author={answer.author}
            date={answer.createdAt}
          />
          <LongText text={answer.text} />
        </div>
      ))}
    </>
  );
}

function Byline({
  label,
  author,
  date,
  extra,
}: {
  label: string;
  author: UserSummaryDto;
  date: string;
  extra?: string;
}) {
  const { config } = usePublicConfig();
  const origin = formatUserOrigin(author, config.usersOriginDisplay);
  const time = formatDateTime(date, config.timezone);
  return (
    <p className="text-xs break-words text-muted-foreground">
      {[label, origin, time, extra].filter(Boolean).join(', ')}
    </p>
  );
}

function LongText({ text }: { text: string }) {
  return <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{text}</p>;
}
