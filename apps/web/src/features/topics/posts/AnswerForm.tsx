import type { AnswerOfPost, DraftDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { LongTextField } from '@/components/ui/fields';
import { useToast } from '@/components/ui/toast';
import { useCreatePost, useDeleteDraft, useEditPost, useSaveDraft } from '../queries';

export function AnswerForm({
  topicId,
  questionId,
  answer,
  draft,
  onDone,
}: {
  topicId: string;
  questionId: string;
  answer?: AnswerOfPost;
  draft?: DraftDto | undefined;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [text, setText] = useState(answer?.text ?? draft?.text ?? '');
  const create = useCreatePost(topicId);
  const edit = useEditPost(topicId, answer?.id ?? '');
  const save = answer ? edit : create;
  const saveDraft = useSaveDraft(topicId);
  const deleteDraft = useDeleteDraft(topicId);
  const error = save.error ?? saveDraft.error;
  const busy = save.isPending || saveDraft.isPending;
  const id = `answer-${answer?.id ?? questionId}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await (answer
        ? edit.mutateAsync({ text })
        : create.mutateAsync({ kind: 'ANSWER', parentId: questionId, text }));
    } catch {
      return; // Shown below through `save.error`
    }
    if (draft) deleteDraft.mutate(draft.id);
    onDone();
  };

  return (
    <form className="space-y-3 py-4" onSubmit={(event) => void submit(event)}>
      <LongTextField
        id={id}
        label={t('topics.answers.text')}
        value={text}
        onChange={setText}
        required
        maxLength={10_000}
      />
      <ErrorAlert error={error} />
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
