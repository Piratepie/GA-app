import { type AgendaAmendmentDto, type AgendaDto, MAX_SUMMARY_LENGTH } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Field } from '@/components/ui/field';
import { LongTextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useAskInTopic, useChangeAmendments } from './queries';

/**
 * From the agenda, so it is about changing that unless somebody chooses an item. A question about an
 * item with a topic goes to the topic, where the people who follow it see it.
 */
export function AskProceduralDialog({
  agenda,
  eventId,
  askInTopicIds,
  onAsked,
  onClose,
}: {
  agenda: AgendaDto;
  eventId: string;
  askInTopicIds: readonly string[];
  onAsked: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const change = useChangeAmendments(eventId);
  const askInTopic = useAskInTopic();
  const [itemId, setItemId] = useState('');
  const [summary, setSummary] = useState('');
  const [text, setText] = useState('');
  const topic = agenda.items.find((item) => item.id === itemId)?.topic;
  const topicId = topic && askInTopicIds.includes(topic.id) ? topic.id : null;

  const submit = async () => {
    if (topicId) await askInTopic.mutateAsync({ topicId, summary, text });
    else await change.mutateAsync({ action: 'propose', input: { itemId: itemId || null, text } });
    onAsked();
  };

  return (
    <FormDialog
      title={t('agenda.amendments.propose')}
      submitLabel={t('agenda.amendments.send')}
      disabled={topicId ? !summary.trim() : !text.trim()}
      onSubmit={submit}
      onClose={onClose}
    >
      <Field
        id="amendment-item"
        label={t('agenda.amendments.about')}
        hint={topicId ? t('agenda.amendments.inTopic', { name: topic?.name }) : undefined}
      >
        <Select
          id="amendment-item"
          value={itemId}
          onChange={(event) => setItemId(event.target.value)}
        >
          <option value="">{t('agenda.amendments.changeAgenda')}</option>
          {agenda.items.map((item, index) => (
            <option key={item.id} value={item.id}>
              {`${index + 1}. ${item.title}`}
            </option>
          ))}
        </Select>
      </Field>
      {topicId && (
        <Field id="amendment-summary" label={t('topics.questions.summary')}>
          <Input
            id="amendment-summary"
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            required
            maxLength={MAX_SUMMARY_LENGTH}
          />
        </Field>
      )}
      <LongTextField
        id="amendment-text"
        label={t(
          topicId
            ? 'topics.questions.text'
            : itemId
              ? 'agenda.amendments.textItem'
              : 'agenda.amendments.text',
        )}
        className="min-h-28"
        value={text}
        onChange={setText}
        required={!topicId}
        maxLength={2000}
      />
      <p className="text-sm text-muted-foreground">{t('agenda.amendments.intro')}</p>
    </FormDialog>
  );
}

export function AnswerDialog({
  amendment,
  eventId,
  onClose,
}: {
  amendment: AgendaAmendmentDto;
  eventId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const change = useChangeAmendments(eventId);
  const [answer, setAnswer] = useState('');
  // Kept from when the dialog opened: a refresh must not hide the answer of somebody else.
  const [previousAnsweredAt] = useState(amendment.answeredAt);
  const send = (status: 'ACCEPTED' | 'DECLINED') =>
    change.mutate(
      { action: 'answer', id: amendment.id, input: { status, answer, previousAnsweredAt } },
      { onSuccess: onClose },
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('agenda.amendments.respondTo', { name: amendment.user.name })}</DialogTitle>
        {amendment.itemTitle === null && (
          <DialogDescription>{t('agenda.amendments.respondIntro')}</DialogDescription>
        )}
        <div className="mt-4 space-y-4">
          <p className="break-words whitespace-pre-wrap">{amendment.text}</p>
          {amendment.answer && (
            <p className="border-s-2 border-border ps-3 text-sm break-words whitespace-pre-wrap">
              {t('agenda.amendments.answer', { answer: amendment.answer })}
            </p>
          )}
          <LongTextField
            id="amendment-answer"
            label={t('agenda.amendments.answerLabel')}
            hint={t('agenda.amendments.answerHint')}
            className="min-h-20"
            value={answer}
            onChange={setAnswer}
            maxLength={1000}
          />
          <ErrorAlert error={change.error} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="outline"
              disabled={change.isPending || !answer.trim()}
              onClick={() => send('DECLINED')}
            >
              {t('agenda.amendments.decline')}
            </Button>
            <Button disabled={change.isPending} onClick={() => send('ACCEPTED')}>
              {t('agenda.amendments.accept')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
