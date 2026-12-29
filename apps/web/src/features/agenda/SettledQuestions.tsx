import type { SpeakerDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import type { AgendaMutation } from './queries';
import { SettleQuestionDialog } from './SettleQuestionDialog';
import { SpeakerName } from './SpeakerName';
import { SpeakerSubject } from './SpeakerSubject';

/** For whoever wonders where a question went. */
export function SettledQuestions({
  title,
  questions,
  change,
}: {
  title: string;
  questions: SpeakerDto[];
  /** Only for the chair, who can still reject one. */
  change?: AgendaMutation;
}) {
  const { t } = useTranslation();
  const [rejecting, setRejecting] = useState<SpeakerDto | null>(null);
  if (questions.length === 0) return null;
  return (
    <DetailDialog title={title} variant="link" className="px-0">
      <ul>
        {questions.map((question) => (
          <li key={question.id} className="py-3">
            <SpeakerName speaker={question} />
            <SpeakerSubject speaker={question} />
            <SettledNote question={question} className="text-sm text-muted-foreground" />
            {change && !question.isOwn && (
              <Button
                variant="link"
                className="px-0"
                aria-label={`${t('agenda.settle.rejected.button')}: ${question.title}`}
                onClick={() => setRejecting(question)}
              >
                {t('agenda.settle.rejected.button')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {change && rejecting && (
        <SettleQuestionDialog
          settling={{ as: 'rejected', question: rejecting }}
          change={change}
          onClose={() => setRejecting(null)}
        />
      )}
    </DetailDialog>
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
