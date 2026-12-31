import { type LiveMessageDto, MAX_REPORT_NOTE_LENGTH, MAX_SUMMARY_LENGTH } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LongTextField, TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { useToast } from '@/components/ui/toast';
import { useDebounced } from '@/lib/useDebounced';
import { useReportAnswered, useSimilarQuestions } from '../queries';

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
  const [search, setSearch] = useState(message.summary ?? '');
  const [chosenId, setChosenId] = useState('');
  const [note, setNote] = useState('');
  const report = useReportAnswered(topicId, message.id);

  const text = useDebounced(search.trim(), 500);
  const similar = useSimilarQuestions(topicId, text, text !== '');
  const questions = (text !== '' && similar.data?.questions) || [];
  // A choice that is no longer on the screen must not be sent.
  const questionId = questions.find((question) => question.id === chosenId)?.id;

  const submit = async () => {
    await report.mutateAsync({ note, ...(questionId ? { questionId } : {}) });
    notify(t('topics.reports.sent'), 'success');
  };

  return (
    <FormDialog
      title={t('topics.reports.dialogTitle')}
      description={t('topics.reports.dialogIntro')}
      submitLabel={t('topics.reports.send')}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        id="report-search"
        label={t('topics.reports.search')}
        type="search"
        value={search}
        maxLength={MAX_SUMMARY_LENGTH}
        onChange={setSearch}
      />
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
      <LongTextField
        id="report-note"
        label={t('topics.reports.note')}
        hint={t('topics.reports.noteHint')}
        className="min-h-16"
        value={note}
        maxLength={MAX_REPORT_NOTE_LENGTH}
        required={!questionId}
        onChange={setNote}
      />
    </FormDialog>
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
