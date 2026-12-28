import type { AgendaItemDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { type LinkOption, useLinkOptions, useSaveAgendaItem } from './api';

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
  const errorMessage = useErrorMessage();
  const saveItem = useSaveAgendaItem(eventId, item?.id ?? null);
  const options = useLinkOptions(eventId);
  const [form, setForm] = useState({
    title: item?.title ?? '',
    description: item?.description ?? '',
    startsAt: item?.startsAt ?? null,
    minutes: item?.minutes ? String(item.minutes) : '',
    proposalId: item?.proposal?.id ?? '',
    topicId: item?.topic?.id ?? '',
    votingSessionId: item?.votingSession?.id ?? '',
  });
  const change = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));

  const save = (event: FormEvent) => {
    event.preventDefault();
    saveItem.mutate(
      {
        title: form.title,
        description: form.description,
        startsAt: form.startsAt,
        minutes: form.minutes ? Number(form.minutes) : null,
        proposalId: form.proposalId || null,
        topicId: form.topicId || null,
        votingSessionId: form.votingSessionId || null,
        ...(!item && afterItemId ? { afterItemId } : {}),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t(item ? 'agenda.editItem' : 'agenda.newItem')}</DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={save}>
          <Field id="item-title" label={t('agenda.itemTitle')}>
            <Input
              id="item-title"
              value={form.title}
              onChange={(event) => change({ title: event.target.value })}
              required
              maxLength={200}
            />
          </Field>
          <Field id="item-description" label={t('agenda.itemDescription')}>
            <Textarea
              id="item-description"
              className="min-h-24"
              value={form.description}
              onChange={(event) => change({ description: event.target.value })}
              maxLength={5000}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <DateTimeField
              id="item-start"
              label={t('agenda.itemStart')}
              hint={t('agenda.itemStartHint')}
              value={form.startsAt}
              onChange={(startsAt) => change({ startsAt })}
            />
            <Field id="item-minutes" label={t('agenda.itemMinutes')}>
              <Input
                id="item-minutes"
                type="number"
                min={1}
                max={1440}
                value={form.minutes}
                onChange={(event) => change({ minutes: event.target.value })}
              />
            </Field>
          </div>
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
          {saveItem.error && <Alert variant="error">{errorMessage(saveItem.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={saveItem.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
    <Field id={id} label={label}>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t('agenda.noLink')}</option>
        {isUnknown && <option value={value}>{t('agenda.unknownLink')}</option>}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}
