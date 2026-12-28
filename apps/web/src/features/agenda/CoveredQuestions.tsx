import type { AgendaDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { SpeakerName } from './SpeakerName';
import { SpeakerSubject } from './SpeakerSubject';

/** Folded below the list, for whoever wonders where a question went. */
export function CoveredQuestions({ covered }: Pick<AgendaDto, 'covered'>) {
  const { t } = useTranslation();
  if (covered.length === 0) return null;
  return (
    <details>
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-medium">
        {t('agenda.covered', { count: covered.length })}
      </summary>
      <ul className="divide-y divide-border">
        {covered.map((question) => (
          <li key={question.id} className="py-3">
            <SpeakerName speaker={question} />
            <SpeakerSubject speaker={question} />
            <p className="text-sm break-words text-muted-foreground">
              {t('agenda.coveredByName', { name: question.coveredBy })}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
