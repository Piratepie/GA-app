import type { AnswerDto, DraftDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDeleteDraft, useSaveAnswer, useSaveDraft } from '../api';

export function AnswerForm({
  topicId,
  questionId,
  answer,
  draft,
  onDone,
}: {
  topicId: string;
  questionId: string;
  answer?: AnswerDto;
  draft?: DraftDto | undefined;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const [text, setText] = useState(answer?.text ?? draft?.text ?? '');
  const save = useSaveAnswer(topicId, questionId, answer?.id);
  const saveDraft = useSaveDraft(topicId);
  const deleteDraft = useDeleteDraft(topicId);
  const error = save.error ?? saveDraft.error;
  const busy = save.isPending || saveDraft.isPending;
  const id = `answer-${answer?.id ?? questionId}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await save.mutateAsync(text);
    } catch {
      return; // Shown below through `save.error`
    }
    if (draft) deleteDraft.mutate(draft.id);
    onDone();
  };

  return (
    <form className="space-y-3" onSubmit={(event) => void submit(event)}>
      <Field id={id} label={t('topics.answers.text')}>
        <Textarea
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          required
          maxLength={10_000}
        />
      </Field>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        {!answer && (
          <Button
            variant="outline"
            disabled={busy || !text.trim()}
            onClick={() =>
              saveDraft.mutate(
                {
                  id: draft?.id,
                  value: { type: 'ANSWER', refId: questionId, summary: null, text },
                },
                { onSuccess: () => notify(t('topics.draftSaved'), 'success') },
              )
            }
          >
            {t('topics.saveDraft')}
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {answer ? t('common.save') : t('topics.answers.post')}
        </Button>
      </div>
    </form>
  );
}
