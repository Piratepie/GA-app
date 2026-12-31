import {
  formatUserOrigin,
  type QaOverviewQuestionDto,
  type QaOverviewTopicDto,
  type UserSummaryDto,
} from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { postLink } from './domain/links';

export function QaOverviewContents({ topics }: { topics: QaOverviewTopicDto[] }) {
  const { t } = useTranslation();
  return (
    <nav aria-labelledby="overview-contents" className="space-y-2 print:hidden">
      <h2 id="overview-contents" className="text-lg font-semibold">
        {t('topics.overview.contents')}
      </h2>
      <ul className="grid gap-x-6 sm:grid-cols-2">
        {topics.map((topic) => (
          <li key={topic.id} className="min-w-0">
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
  );
}

export function TopicSection({ topic }: { topic: QaOverviewTopicDto }) {
  const id = `topic-${topic.id}`;
  return (
    <section aria-labelledby={id} className="space-y-4">
      <div className="space-y-1 break-inside-avoid break-after-avoid">
        <h2 id={id} className="scroll-mt-24 text-lg font-semibold break-words">
          <Link to={`/topics/${topic.id}`} className="underline-offset-4 hover:underline">
            {topic.name}
          </Link>
        </h2>
        <p className="text-sm break-words text-muted-foreground">
          {[topic.event.name, topic.category.name, topic.subjects.join(', ')]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <ol>
        {topic.questions.map((question) => (
          <li key={question.id} className="space-y-3 py-5 first:pt-0 last:pb-0">
            <QuestionWithAnswers topicId={topic.id} question={question} />
          </li>
        ))}
      </ol>
    </section>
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
          <Link to={postLink(topicId, question.id)} className="underline-offset-4 hover:underline">
            {question.summary}
          </Link>
        </h3>
        <Byline
          label={t('topics.overview.askedBy', {
            name: question.author?.name ?? t('topics.live.anonymousAuthor'),
          })}
          author={question.author}
          date={question.createdAt}
          {...(question.numOfUpvotes > 0
            ? { extra: t('topics.overview.upvotes', { count: question.numOfUpvotes }) }
            : {})}
        />
      </div>
      {question.text && question.text !== question.summary && <LongText text={question.text} />}
      {question.answers.length === 0 && (
        <p className="text-sm text-muted-foreground italic">{t('topics.overview.unanswered')}</p>
      )}
      {question.answers.map((answer) => (
        <div
          key={answer.id}
          className="space-y-1 rounded-control bg-surface px-3 py-2 print:bg-transparent"
        >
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
  author: UserSummaryDto | null;
  date: string;
  extra?: string;
}) {
  const { config } = usePublicConfig();
  const origin = author && formatUserOrigin(author, config.usersOriginDisplay);
  const time = formatDateTime(date, config.timezone);
  return (
    <p className="text-sm break-words text-muted-foreground">
      {[label, origin, time, extra].filter(Boolean).join(', ')}
    </p>
  );
}

function LongText({ text }: { text: string }) {
  return <p className="max-w-prose leading-relaxed break-words whitespace-pre-wrap">{text}</p>;
}
