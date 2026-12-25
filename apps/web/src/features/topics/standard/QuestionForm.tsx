import { type DraftDto, MAX_SUMMARY_LENGTH, type QuestionDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDeleteDraft, useSaveDraft, useSaveQuestion } from '../api';
import { SimilarQuestions } from '../components/SimilarQuestions';

/** Asks a question, continuing from a saved draft, or edits an existing question. */
export function QuestionForm({
  topicId,
  question,
  draft,
  onDone,
}: {
  topicId: string;
  question?: QuestionDto;
  draft?: DraftDto | undefined;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const [summary, setSummary] = useState(question?.summary ?? draft?.summary ?? '');
  const [text, setText] = useState(question?.text ?? draft?.text ?? '');
  const save = useSaveQuestion(topicId, question?.id);
  const saveDraft = useSaveDraft(topicId);
  const deleteDraft = useDeleteDraft(topicId);
  const error = save.error ?? saveDraft.error;
  const busy = save.isPending || saveDraft.isPending;
  // One short field is enough to start with. The rest appears once somebody writes.
  const showDetails = Boolean(question || summary || text);
  const id = `question-${question?.id ?? 'new'}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await save.mutateAsync({ summary, text });
    } catch {
      return; // Shown below through `save.error`
    }
    if (draft) deleteDraft.mutate(draft.id);
    if (!question) {
      setSummary('');
      setText('');
      notify(t('topics.questions.posted'), 'success');
    }
    onDone?.();
  };

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <Field
        id={`${id}-summary`}
        label={t('topics.questions.summary')}
        hint={t('topics.charactersLeft', { count: MAX_SUMMARY_LENGTH - summary.length })}
      >
        <Input
          id={`${id}-summary`}
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          required
          maxLength={MAX_SUMMARY_LENGTH}
        />
      </Field>
      {!question && <SimilarQuestions topicId={topicId} text={summary} />}
      {showDetails && (
        <Field id={`${id}-text`} label={t('topics.questions.text')}>
          <Textarea
            id={`${id}-text`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={10_000}
          />
        </Field>
      )}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        {onDone && (
          <Button variant="outline" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        )}
        {!question && showDetails && (
          <Button
            variant="outline"
            disabled={busy || (!summary.trim() && !text.trim())}
            onClick={() =>
              saveDraft.mutate(
                { id: draft?.id, value: { type: 'QUESTION', refId: topicId, summary, text } },
                { onSuccess: () => notify(t('topics.draftSaved'), 'success') },
              )
            }
          >
            {t('topics.saveDraft')}
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {question ? t('common.save') : t('topics.questions.post')}
        </Button>
      </div>
    </form>
  );
}
