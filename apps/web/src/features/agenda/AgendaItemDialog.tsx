import type { AgendaItemDto, SaveAgendaItemInput } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-time-field';
import { LongTextField, SelectField, TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { isOverwriting, type LiveEdits, noEdits, withEdit } from './domain/liveForm';
import { type LinkOption, useLinkOptions, useSaveAgendaItem } from './queries';

function formOf(item: AgendaItemDto | null) {
  return {
    title: item?.title ?? '',
    description: item?.description ?? '',
    startsAt: item?.startsAt ?? null,
    minutes: item?.minutes ? String(item.minutes) : '',
    proposalId: item?.proposal?.id ?? '',
    topicId: item?.topic?.id ?? '',
    votingSessionId: item?.votingSession?.id ?? '',
  };
}
type ItemValues = ReturnType<typeof formOf>;

const toInput = (form: ItemValues): SaveAgendaItemInput => ({
  title: form.title,
  description: form.description,
  startsAt: form.startsAt,
  minutes: form.minutes ? Number(form.minutes) : null,
  proposalId: form.proposalId || null,
  topicId: form.topicId || null,
  votingSessionId: form.votingSessionId || null,
});

export function AgendaItemDialog({
  eventId,
  item,
  afterItemId,
  onClose,
}: {
  eventId: string;
  item: AgendaItemDto | null;
  /** Where a new item goes, if it has no time. */
  afterItemId?: string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const saveItem = useSaveAgendaItem(eventId, item?.id ?? null);
  // What this person did not touch follows what others save.
  const saved = formOf(item);
  const [edits, setEdits] = useState<LiveEdits<ItemValues>>(noEdits);
  const form = { ...saved, ...edits.typed };
  const change = (patch: Partial<ItemValues>) => setEdits((now) => withEdit(now, saved, patch));

  const save = () =>
    saveItem.mutateAsync({
      ...toInput(form),
      previous: toInput({ ...saved, ...edits.old }),
      ...(!item && afterItemId ? { afterItemId } : {}),
    });

  return (
    <FormDialog
      title={t(item ? 'agenda.editItem' : 'agenda.newItem')}
      className="max-w-2xl"
      submitLabel={t('common.save')}
      onSubmit={save}
      onClose={onClose}
    >
      {isOverwriting(edits, saved) && (
        <Alert variant="warning">
          {t('agenda.changedByOther')}{' '}
          <Button variant="link" size="sm" onClick={() => setEdits(noEdits)}>
            {t('agenda.loadNew')}
          </Button>
        </Alert>
      )}
      <TextField
        id="item-title"
        label={t('agenda.itemTitle')}
        value={form.title}
        onChange={(value) => change({ title: value })}
        required
        maxLength={200}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <DateTimeField
          id="item-start"
          label={t('agenda.itemStart')}
          hint={t('agenda.itemStartHint')}
          value={form.startsAt}
          onChange={(startsAt) => change({ startsAt })}
        />
        <TextField
          id="item-minutes"
          label={t('agenda.itemMinutes')}
          type="number"
          min={1}
          max={1440}
          value={form.minutes}
          onChange={(value) => change({ minutes: value })}
        />
      </div>
      <LongTextField
        id="item-description"
        label={t('agenda.itemDescription')}
        className="min-h-24"
        value={form.description}
        onChange={(value) => change({ description: value })}
        maxLength={5000}
      />
      <LinkFields eventId={eventId} form={form} change={change} />
    </FormDialog>
  );
}

/** What the item is about, so that people get there with one tap. */
function LinkFields({
  eventId,
  form,
  change,
}: {
  eventId: string;
  form: ItemValues;
  change: (patch: Partial<ItemValues>) => void;
}) {
  const { t } = useTranslation();
  const options = useLinkOptions(eventId);
  return (
    <div className="grid items-start gap-3 sm:grid-cols-3">
      <LinkSelect
        id="item-proposal"
        label={t('agenda.itemProposal')}
        options={options.proposals}
        value={form.proposalId}
        onChange={(proposalId) => change({ proposalId })}
      />
      <LinkSelect
        id="item-topic"
        label={t('agenda.itemTopic')}
        options={options.topics}
        value={form.topicId}
        onChange={(topicId) => change({ topicId })}
      />
      <LinkSelect
        id="item-vote"
        label={t('agenda.itemVote')}
        options={options.votes}
        value={form.votingSessionId}
        onChange={(votingSessionId) => change({ votingSessionId })}
      />
    </div>
  );
}

function LinkSelect({
  id,
  label,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  options: readonly LinkOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  // Keeps a link that somebody else made to something this person cannot see.
  const isUnknown = value !== '' && !options.some((option) => option.id === value);
  return (
    <SelectField
      id={id}
      label={label}
      value={value}
      options={[
        { id: '', name: t('agenda.noLink') },
        ...(isUnknown ? [{ id: value, name: t('agenda.unknownLink') }] : []),
        ...options,
      ]}
      onChange={onChange}
    />
  );
}
