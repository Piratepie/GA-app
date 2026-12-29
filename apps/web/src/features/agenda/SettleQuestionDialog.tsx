import type { SpeakerDto } from '@ga-app/shared';
import { type ChangeEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { AgendaMutation } from './queries';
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
  change: AgendaMutation;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const control = {
    id: 'settle-question',
    value: text,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setText(event.target.value),
    required: true,
  };

  const { id } = question;
  const submit = () =>
    change.mutateAsync(
      as === 'covered'
        ? { action: 'coverQuestion', id, input: { coveredBy: text } }
        : { action: 'rejectQuestion', id, input: { reason: text } },
    );

  return (
    <FormDialog
      title={t(`agenda.settle.${as}.title`)}
      description={t(`agenda.settle.${as}.intro`)}
      submitLabel={t(`agenda.settle.${as}.button`)}
      disabled={!text.trim()}
      onSubmit={submit}
      onClose={onClose}
    >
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
    </FormDialog>
  );
}
