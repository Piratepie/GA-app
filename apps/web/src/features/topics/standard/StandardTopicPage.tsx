import { QuestionSortSchema, type TopicDto } from '@ga-app/shared';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { AttachmentList } from '@/components/attachments/AttachmentList';
import { BackLink } from '@/components/layout/BackLink';
import { FollowButton } from '@/components/notifications/FollowButton';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { RichText } from '@/components/ui/rich-text';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { LinkedDates } from '@/features/calendar';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { goToElement } from '@/lib/useLinkedElement';
import { useUrlFilter } from '@/lib/useUrlFilter';
import {
  useDrafts,
  useQuestion,
  useQuestions,
  useRelatedTopics,
  useStandardTopicUpdates,
  useTopic,
} from '../api';
import { Subjects } from '../components/Subjects';
import { TopicAdminActions } from '../components/TopicAdminActions';
import { TopicBadges } from '../components/TopicBadges';
import { QuestionCard } from './QuestionCard';
import { QuestionForm } from './QuestionForm';

export function StandardTopicPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const topic = useTopic(id);
  const [params] = useSearchParams();
  const linkedQuestion = params.get('question');
  useStandardTopicUpdates(id);

  if (topic.error) return <Alert variant="error">{errorMessage(topic.error)}</Alert>;
  if (!topic.data) return <Skeleton className="h-64 w-full" />;
  if (topic.data.type === 'LIVE') return <Navigate to={`/topics/${id}/live`} replace />;
  return (
    <div className="space-y-6">
      <BackLink to="/topics">{t('topics.back')}</BackLink>
      <TopicOverview topic={topic.data} />
      <LinkedDates type="TOPIC" id={id} name={topic.data.name} />
      {linkedQuestion ? (
        <LinkedQuestion
          key={params.toString()}
          topic={topic.data}
          id={linkedQuestion}
          answerId={params.get('answer')}
        />
      ) : (
        <Questions topic={topic.data} />
      )}
    </div>
  );
}

function TopicOverview({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const related = useRelatedTopics(topic.id);
  const time = (iso: string) => formatDateTime(iso, config.timezone);
  return (
    <Card className="space-y-5 p-5">
      <div className="space-y-3">
        <TopicBadges topic={topic} />
        <h1 className="text-2xl font-bold tracking-tight break-words text-foreground">
          {topic.name}
        </h1>
        <Subjects subjects={topic.subjects} />
        {!topic.isClosed && topic.willCloseAt && (
          <p className="text-sm text-muted-foreground">
            {t('topics.openUntil', { time: time(topic.willCloseAt) })}
          </p>
        )}
        {topic.isClosed && topic.acceptAnswersUntil && (
          <p className="text-sm text-muted-foreground">
            {t('topics.answersUntil', { time: time(topic.acceptAnswersUntil) })}
          </p>
        )}
        {!topic.isDraft && <FollowButton type="topic" id={topic.id} />}
      </div>
      {can('topics.manage') && <TopicAdminActions topic={topic} />}
      <RichText html={topic.content} />
      {topic.attachments.length > 0 && (
        <section aria-labelledby="topic-attachments" className="space-y-2">
          <h2 id="topic-attachments" className="font-semibold">
            {t('attachments.title')}
          </h2>
          <AttachmentList attachments={topic.attachments} />
        </section>
      )}
      {related.data && related.data.related.length > 0 && (
        <section aria-labelledby="topic-related" className="space-y-2">
          <h2 id="topic-related" className="font-semibold">
            {t('topics.related.title')}
          </h2>
          <ul className="space-y-1">
            {related.data.related.map((other) => (
              <li key={other.id}>
                <Link
                  to={`/topics/${other.id}`}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-esn-cyan-text underline-offset-4 hover:underline"
                >
                  {other.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Card>
  );
}

/** What a link to one question shows: only that one, wherever it is in the list. */
function LinkedQuestion({
  topic,
  id,
  answerId,
}: {
  topic: TopicDto;
  id: string;
  answerId: string | null;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const drafts = useDrafts(topic.id);
  const question = useQuestion(topic.id, id);
  const heading = useRef<HTMLHeadingElement>(null);
  const isLoading = question.isLoading;

  // The description of the topic comes first and can be long.
  useEffect(() => {
    if (isLoading) return;
    const answer = answerId ? document.getElementById(`answer-${answerId}`) : null;
    goToElement(answer ?? heading.current);
  }, [isLoading, answerId]);

  return (
    <section aria-labelledby="topic-question" className="space-y-4">
      <h2
        id="topic-question"
        ref={heading}
        tabIndex={-1}
        className="scroll-mt-24 text-xl font-bold tracking-tight"
      >
        {t('topics.questions.linked')}
      </h2>
      {isLoading && <Skeleton className="h-40 w-full" />}
      {question.error && <Alert variant="error">{errorMessage(question.error)}</Alert>}
      {question.data && (
        <QuestionCard
          topic={topic}
          question={question.data}
          linkedAnswerId={answerId}
          answerDraft={drafts.data?.drafts.find(
            (draft) => draft.type === 'ANSWER' && draft.refId === id,
          )}
        />
      )}
      <Link to={`/topics/${topic.id}/standard`} className={buttonVariants({ variant: 'outline' })}>
        {t('topics.questions.showAll')}
      </Link>
    </section>
  );
}

function Questions({ topic }: { topic: TopicDto }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const drafts = useDrafts(topic.id);
  const [filter, setFilter] = useUrlFilter({ search: '', sort: 'activity', page: '1' });
  const questions = useQuestions(topic.id, {
    // An address can be typed by hand
    sort: QuestionSortSchema.catch('activity').parse(filter.sort),
    page: Number(filter.page) || 1,
    search: useDebounced(filter.search.trim()),
  });

  return (
    <section aria-labelledby="topic-questions" className="space-y-4">
      <h2 id="topic-questions" className="text-xl font-bold tracking-tight">
        {t('topics.questions.title')}
      </h2>
      {topic.canPost && drafts.data && (
        <Card className="p-5">
          <QuestionForm
            topicId={topic.id}
            draft={drafts.data.drafts.find((draft) => draft.type === 'QUESTION')}
          />
        </Card>
      )}
      {(topic.numOfQuestions > 1 || filter.search) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="questions-search" label={t('topics.questions.search')}>
            <Input
              id="questions-search"
              type="search"
              value={filter.search}
              onChange={(event) => setFilter({ search: event.target.value, page: '1' })}
            />
          </Field>
          <Field id="questions-sort" label={t('topics.filters.sort')}>
            <Select
              id="questions-sort"
              value={filter.sort}
              onChange={(event) => setFilter({ sort: event.target.value, page: '1' })}
            >
              {QuestionSortSchema.options.map((sort) => (
                <option key={sort} value={sort}>
                  {t(`topics.questions.sort.${sort}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      {questions.isLoading && <Skeleton className="h-40 w-full" />}
      {questions.error && <Alert variant="error">{errorMessage(questions.error)}</Alert>}
      {questions.data?.questions.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {t(filter.search ? 'common.noResults' : 'topics.questions.empty')}
        </p>
      )}
      <ul className="space-y-4">
        {questions.data?.questions.map((question) => (
          <li key={question.id}>
            <QuestionCard
              topic={topic}
              question={question}
              answerDraft={drafts.data?.drafts.find(
                (draft) => draft.type === 'ANSWER' && draft.refId === question.id,
              )}
            />
          </li>
        ))}
      </ul>
      {questions.data && (
        <Pagination
          meta={questions.data}
          onPageChange={(page) => setFilter({ page: String(page) })}
        />
      )}
    </section>
  );
}
