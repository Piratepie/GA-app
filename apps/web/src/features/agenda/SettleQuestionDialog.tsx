import type { SpeakerDto } from '@ga-app/shared';
import { type ChangeEvent, type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useErrorMessage } from '@/lib/useErrorMessage';
import type { useChangeAgenda } from './api';
import { SpeakerSubject } from './SpeakerSubject';

export interface Settling {
  /** Covered asks for a name, and rejected for a reason. */
  as: 'covered' | 'rejected';
  question: SpeakerDto;
}

/** Takes a question off the list without giving it the floor. */
export function SettleQuestionDialog({
  settling: { as, question },
  change,
  onClose,
}: {
  settling: Settling;
  change: ReturnType<typeof useChangeAgenda>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [error, setError] = useState<Error | null>(null);
  const [text, setText] = useState('');
  const control = {
    id: 'settle-question',
    value: text,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setText(event.target.value),
    required: true,
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const { id } = question;
    change.mutate(
      as === 'covered'
        ? { action: 'coverQuestion', id, input: { coveredBy: text } }
        : { action: 'rejectQuestion', id, input: { reason: text } },
      { onSuccess: onClose, onError: setError },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t(`agenda.settle.${as}.title`)}</DialogTitle>
        <DialogDescription>{t(`agenda.settle.${as}.intro`)}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <SpeakerSubject speaker={question} />
          <Field
            id="settle-question"
            label={t(`agenda.settle.${as}.label`)}
            hint={t(`agenda.settle.${as}.hint`)}
          >
            {as === 'covered' ? (
              <Input {...control} maxLength={140} />
            ) : (
              <Textarea {...control} className="min-h-20" maxLength={300} />
            )}
          </Field>
          {error && <Alert variant="error">{errorMessage(error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={change.isPending || !text.trim()}>
              {t(`agenda.settle.${as}.button`)}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
