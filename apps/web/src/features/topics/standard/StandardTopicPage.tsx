import { DraftType, type TopicDto, TopicType } from '@ga-app/shared';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { buttonVariants } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { goToElement } from '@/lib/useLinkedElement';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { TopicPage } from '../components/TopicPage';
import { useDrafts, useQuestion, useStandardTopicUpdates, useTopic } from '../queries';
import { ALL_QUESTIONS, QuestionList } from './QuestionList';
import { QuestionRow } from './QuestionRow';

export function StandardTopicPage() {
  const { id = '' } = useParams();
  const topic = useTopic(id);
  const [params] = useSearchParams();
  const linkedQuestion = params.get('question');
  useStandardTopicUpdates(id);

  if (!topic.data) return <PageNotLoaded error={topic.error} />;
  if (topic.data.type === TopicType.LIVE) return <Navigate to={`/topics/${id}/live`} replace />;
  return (
    <TopicPage key={topic.data.id} topic={topic.data}>
      {linkedQuestion ? (
        <LinkedQuestion
          key={params.toString()}
          topic={topic.data}
          id={linkedQuestion}
          answerId={params.get('answer')}
        />
      ) : (
        <AllQuestions topic={topic.data} />
      )}
    </TopicPage>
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
        className="scroll-mt-24 text-lg font-semibold"
      >
        {t('topics.questions.linked')}
      </h2>
      {isLoading && <Skeleton className="h-40 w-full" />}
      <ErrorAlert error={question.error} />
      {question.data && (
        <QuestionRow
          topic={topic}
          question={question.data}
          linkedAnswerId={answerId}
          answerDraft={drafts.data?.drafts.find(
            (draft) => draft.type === DraftType.ANSWER && draft.refId === id,
          )}
        />
      )}
      <Link to={`/topics/${topic.id}/standard`} className={buttonVariants({ variant: 'link' })}>
        {t('topics.questions.showAll')}
      </Link>
    </section>
  );
}

function AllQuestions({ topic }: { topic: TopicDto }) {
  const [filter, setFilter] = useUrlFilter(ALL_QUESTIONS);
  return <QuestionList topic={topic} filter={filter} onFilter={setFilter} />;
}
