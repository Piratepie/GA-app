import { type DraftDto, MAX_SUMMARY_LENGTH, type QuestionDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Field } from '@/components/ui/field';
import { LongTextField } from '@/components/ui/fields';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { SimilarQuestions } from '../components/SimilarQuestions';
import { useDeleteDraft, useSaveDraft, useSaveQuestion } from '../queries';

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
    <form
      className="flex flex-wrap items-end gap-3 *:min-w-0 *:basis-full"
      onSubmit={(event) => void submit(event)}
    >
      <div className={showDetails ? undefined : 'sm:flex-1 sm:basis-0'}>
        <Field
          id={`${id}-summary`}
          label={t('topics.questions.summary')}
          isLabelHidden={!showDetails}
        >
          <Input
            id={`${id}-summary`}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder={t('topics.questions.placeholder')}
            required
            maxLength={MAX_SUMMARY_LENGTH}
            aria-describedby={`${id}-summary-left`}
          />
        </Field>
        <p id={`${id}-summary-left`} className="mt-1 text-sm text-muted-foreground empty:hidden">
          {summary && t('topics.charactersLeft', { count: MAX_SUMMARY_LENGTH - summary.length })}
        </p>
        {!question && <SimilarQuestions topicId={topicId} text={summary} />}
      </div>
      {showDetails && (
        <LongTextField
          id={`${id}-text`}
          label={t('topics.questions.text')}
          value={text}
          onChange={setText}
          maxLength={10_000}
        />
      )}
      <ErrorAlert error={error} />
      <div className={cn('flex flex-wrap justify-end gap-2', !showDetails && 'sm:basis-auto')}>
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
