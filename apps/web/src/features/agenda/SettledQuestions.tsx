import type { SpeakerDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { SpeakerName } from './SpeakerName';
import { SpeakerSubject } from './SpeakerSubject';

/** Folded below the list, for whoever wonders where a question went. */
export function SettledQuestions({
  summary,
  questions,
}: {
  summary: string;
  questions: SpeakerDto[];
}) {
  if (questions.length === 0) return null;
  return (
    <details>
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-medium">
        {summary}
      </summary>
      <ul className="divide-y divide-border">
        {questions.map((question) => (
          <li key={question.id} className="py-3">
            <SpeakerName speaker={question} />
            <SpeakerSubject speaker={question} />
            <SettledNote question={question} className="text-sm text-muted-foreground" />
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Who covered the question, or why the chair rejected it. */
export function SettledNote({
  question: { coveredBy, rejectionReason },
  className = '',
}: {
  question: SpeakerDto;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <p className={`break-words ${className}`}>
      {coveredBy
        ? t('agenda.coveredByName', { name: coveredBy })
        : t('agenda.rejectedBecause', { reason: rejectionReason })}
    </p>
  );
}
