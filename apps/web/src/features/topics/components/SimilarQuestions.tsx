import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { useDebounced } from '@/lib/useDebounced';
import { useSimilarQuestions } from '../api';
import { questionLink } from '../links';

const MIN_LENGTH = 3;

/** Shows, while somebody types a question, whether it was already asked and answered in writing. */
export function SimilarQuestions({ topicId, text }: { topicId: string; text: string }) {
  const { t } = useTranslation();
  const search = useDebounced(text.trim(), 500);
  const isLongEnough = search.length >= MIN_LENGTH && text.trim() !== '';
  const similar = useSimilarQuestions(topicId, search, isLongEnough);
  const questions = (isLongEnough && similar.data?.questions) || [];

  return (
    <div>
      <p role="status" className="text-sm font-semibold">
        {questions.length > 0 && t('topics.similar.title', { count: questions.length })}
      </p>
      {questions.length > 0 && (
        <div className="mt-1 space-y-3 rounded-lg border border-border bg-surface p-4">
          <p className="text-xs text-muted-foreground">{t('topics.similar.hint')}</p>
          <ul className="divide-y divide-border">
            {questions.map((question) => (
              <li key={question.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <Badge variant={question.answer === null ? 'outline' : 'success'}>
                  {t(
                    question.answer === null
                      ? 'topics.similar.unanswered'
                      : 'topics.similar.answered',
                  )}
                </Badge>
                <a
                  href={questionLink(question.topic.id, question.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center text-sm font-medium text-esn-cyan-text underline underline-offset-4"
                >
                  <span className="min-w-0 break-words">
                    {question.summary}
                    <span className="sr-only"> {t('topics.similar.newTab')}</span>
                  </span>
                </a>
                {question.answer !== null && (
                  <p className="line-clamp-3 text-sm break-words">{question.answer}</p>
                )}
                <p className="text-xs break-words text-muted-foreground">
                  {question.topic.name}, {question.event.name}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
