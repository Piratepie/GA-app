import type { SpeakerDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useErrorMessage } from '@/lib/useErrorMessage';
import type { useChangeAgenda } from './api';
import { SpeakerSubject } from './SpeakerSubject';

/** For the chair and whoever asked: this question does not need the floor any more. */
export function CoverQuestionDialog({
  question,
  change,
  onClose,
}: {
  question: SpeakerDto;
  change: ReturnType<typeof useChangeAgenda>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [error, setError] = useState<Error | null>(null);
  const [coveredBy, setCoveredBy] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    change.mutate(
      { action: 'coverQuestion', id: question.id, input: { coveredBy } },
      { onSuccess: onClose, onError: setError },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('agenda.coverTitle')}</DialogTitle>
        <DialogDescription>{t('agenda.coverIntro')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <SpeakerSubject speaker={question} />
          <Field id="covered-by" label={t('agenda.coveredBy')} hint={t('agenda.coveredByHint')}>
            <Input
              id="covered-by"
              value={coveredBy}
              onChange={(event) => setCoveredBy(event.target.value)}
              maxLength={140}
              required
            />
          </Field>
          {error && <Alert variant="error">{errorMessage(error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={change.isPending || !coveredBy.trim()}>
              {t('agenda.cover')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
