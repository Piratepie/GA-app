import { type LiveMessageDto, MAX_REPORT_NOTE_LENGTH, MAX_SUMMARY_LENGTH } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useReportAnswered, useSimilarQuestions } from '../api';

/** Tells the moderators where a live question was already answered. */
export function ReportAnsweredDialog({
  topicId,
  message,
  onClose,
}: {
  topicId: string;
  message: LiveMessageDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const [search, setSearch] = useState(message.summary ?? '');
  const [chosenId, setChosenId] = useState('');
  const [note, setNote] = useState('');
  const report = useReportAnswered(topicId, message.id);

  const text = useDebounced(search.trim(), 500);
  const similar = useSimilarQuestions(topicId, text, text !== '');
  const questions = (text !== '' && similar.data?.questions) || [];
  // A choice that is no longer on the screen must not be sent.
  const questionId = questions.find((question) => question.id === chosenId)?.id;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await report.mutateAsync({ note, ...(questionId ? { questionId } : {}) });
      notify(t('topics.reports.sent'), 'success');
      onClose();
    } catch {
      // Shown below through `report.error`
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('topics.reports.dialogTitle')}</DialogTitle>
        <DialogDescription>{t('topics.reports.dialogIntro')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(event) => void submit(event)}>
          <Field id="report-search" label={t('topics.reports.search')}>
            <Input
              id="report-search"
              type="search"
              value={search}
              maxLength={MAX_SUMMARY_LENGTH}
              onChange={(event) => setSearch(event.target.value)}
            />
          </Field>
          {questions.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="text-sm font-medium">{t('topics.reports.matches')}</legend>
              {questions.map((question) => (
                <Choice
                  key={question.id}
                  isChosen={question.id === questionId}
                  onChoose={() => setChosenId(question.id)}
                  label={question.summary}
                  detail={question.answer ?? t('topics.similar.unanswered')}
                  source={question.topic.name}
                />
              ))}
              <Choice
                isChosen={!questionId}
                onChoose={() => setChosenId('')}
                label={t('topics.reports.noneOfThese')}
              />
            </fieldset>
          )}
          <p role="status" className="text-sm text-muted-foreground empty:hidden">
            {similar.data && questions.length === 0 && t('topics.reports.noMatches')}
          </p>
          <Field
            id="report-note"
            label={t('topics.reports.note')}
            hint={t('topics.reports.noteHint')}
          >
            <Textarea
              id="report-note"
              className="min-h-16"
              value={note}
              maxLength={MAX_REPORT_NOTE_LENGTH}
              required={!questionId}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          {report.error && <Alert variant="error">{errorMessage(report.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={report.isPending}>
              {t('topics.reports.send')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Choice({
  isChosen,
  onChoose,
  label,
  detail,
  source,
}: {
  isChosen: boolean;
  onChoose: () => void;
  label: string;
  detail?: string;
  source?: string;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
      <input
        type="radio"
        name="report-question"
        className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
        checked={isChosen}
        onChange={onChoose}
      />
      <span className="min-w-0 space-y-1">
        <span className="block font-medium break-words">{label}</span>
        {detail && <span className="line-clamp-2 break-words">{detail}</span>}
        {source && (
          <span className="block text-xs break-words text-muted-foreground">{source}</span>
        )}
      </span>
    </label>
  );
}
