import type { AgendaItemDto } from '@ga-app/shared';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import {
  type ChangeEvent,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { DateInput } from '@/components/ui/date-input';
import { EditButton } from '@/components/ui/edit-button';
import { Input } from '@/components/ui/input';
import { rowsHead } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { formatDateTime, toLocalInputValue } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AgendaItemDialog } from './AgendaItemDialog';
import { canDeleteItem } from './domain/deletable';
import { IconButton } from './IconButton';
import { DeleteItemDialog, type Moves } from './ItemActions';
import { PlannedTime } from './ItemTime';
import type { AgendaMutation, ItemPatch } from './queries';
import type { AgendaTime } from './times';

const COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_5rem] gap-x-3 gap-y-2 lg:grid-cols-[1.25rem_minmax(0,1fr)_14rem_5rem_11.5rem]';

/** The items of one day as fields. What somebody types is saved when they leave the field. */
export function EditableItems({
  rows,
  times,
  eventId,
  change,
  movesFor,
}: {
  rows: readonly { item: AgendaItemDto; index: number }[];
  times: readonly AgendaTime[];
  eventId: string;
  change: AgendaMutation;
  movesFor: (row: number) => Moves;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <div
        aria-hidden="true"
        className={cn(rowsHead, COLUMNS, 'hidden min-h-10 items-center py-1 lg:grid')}
      >
        <span className="col-start-2">{t('agenda.times.item')}</span>
        <span>{t('agenda.itemStart')}</span>
        <span>{t('agenda.edit.minutes')}</span>
      </div>
      <ol className="divide-y divide-border">
        {rows.map(({ item, index }, row) => (
          <EditableRow
            key={item.id}
            item={item}
            number={index + 1}
            time={times[index]}
            eventId={eventId}
            change={change}
            {...movesFor(row)}
          />
        ))}
      </ol>
    </div>
  );
}

function EditableRow({
  item,
  number,
  time,
  eventId,
  change,
  canMove,
  onMove,
}: {
  item: AgendaItemDto;
  number: number;
  time: AgendaTime | undefined;
  eventId: string;
  change: AgendaMutation;
} & Moves) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'details' | 'delete' | null>(null);
  const { title, startsAt, minutes } = item;
  const save = (patch: ItemPatch, previous: ItemPatch) =>
    change.mutate({ action: 'patchItem', item, patch, previous });
  const { config } = usePublicConfig();
  // The field is in the time zone of the device, and the agenda in that of the app.
  const inAppZone = startsAt && formatDateTime(startsAt, config.timezone);
  const isElsewhere = startsAt !== null && inAppZone !== formatDateTime(startsAt);
  const start = startsAt ? toLocalInputValue(new Date(startsAt)) : '';
  return (
    <li id={`item-${item.id}`} className={cn(COLUMNS, 'items-center py-2')}>
      <span className="text-sm font-semibold text-muted-foreground tabular-nums max-lg:hidden">
        {number}
      </span>
      <SavedInput
        className="max-lg:col-span-2"
        aria-label={`${t('agenda.itemTitle')}: ${title}`}
        saved={title}
        required
        maxLength={200}
        onSave={(value, old) => save({ title: value }, { title: old })}
      />
      <div>
        <SavedInput
          type="datetime-local"
          aria-label={`${t('agenda.itemStart')}: ${title}`}
          saved={start}
          emptyText={t('agenda.edit.follows')}
          onSave={(value, old) =>
            save(
              { startsAt: toMoment(value) },
              { startsAt: old === start ? startsAt : toMoment(old) },
            )
          }
        />
        {isElsewhere && (
          <p className="pt-0.5 text-sm text-muted-foreground">
            {t('common.inTimeZone', { time: inAppZone, zone: config.timezone })}
          </p>
        )}
        {!startsAt && time?.planned.startsAt && (
          <p className="pt-0.5 text-sm text-muted-foreground tabular-nums">
            <PlannedTime item={item} time={time} />
          </p>
        )}
      </div>
      <SavedInput
        type="number"
        min={1}
        max={1440}
        className="self-start"
        aria-label={`${t('agenda.itemMinutes')}: ${title}`}
        saved={minutes === null ? '' : String(minutes)}
        onSave={(value, old) => save({ minutes: toMinutes(value) }, { minutes: toMinutes(old) })}
      />
      <div className="flex justify-end max-lg:col-span-2">
        <IconButton
          icon={ArrowUp}
          label={t('agenda.moveUp', { title })}
          disabled={!canMove(-1) || change.isPending}
          onClick={() => onMove(-1)}
        />
        <IconButton
          icon={ArrowDown}
          label={t('agenda.moveDown', { title })}
          disabled={!canMove(1) || change.isPending}
          onClick={() => onMove(1)}
        />
        <EditButton
          name={title}
          label={t('agenda.edit.details')}
          onClick={() => setOpen('details')}
        />
        <IconButton
          icon={Trash2}
          label={`${t('common.delete')}: ${title}`}
          disabled={!canDeleteItem(item)}
          onClick={() => setOpen('delete')}
        />
      </div>
      {open === 'details' && (
        <AgendaItemDialog eventId={eventId} item={item} onClose={() => setOpen(null)} />
      )}
      {open === 'delete' && (
        <DeleteItemDialog item={item} change={change} onClose={() => setOpen(null)} />
      )}
    </li>
  );
}

const toMoment = (value: string) => (value ? new Date(value).toISOString() : null);
const toMinutes = (value: string) => (value ? Number(value) : null);

/** A field that saves when somebody leaves it or presses Enter. What is not right goes back. */
function SavedInput({
  saved,
  onSave,
  type = 'text',
  emptyText,
  ...props
}: {
  saved: string;
  type?: 'text' | 'number' | 'datetime-local';
  emptyText?: string;
  /** `old` is what was there when somebody began to type. */
  onSave: (value: string, old: string) => void;
} & Omit<ComponentProps<typeof Input>, 'type' | 'value' | 'onChange' | 'onBlur' | 'onKeyDown'>) {
  /** Null while it says what is saved, so that a change by somebody else shows as well. */
  const [draft, setDraft] = useState<{ value: string; old: string } | null>(null);
  const save = (isValid: boolean) => {
    const value = draft?.value.trim();
    if (draft && value !== undefined && value !== draft.old && isValid) onSave(value, draft.old);
    setDraft(null);
  };
  const field = {
    ...props,
    value: draft?.value ?? saved,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setDraft((typed) => ({ value, old: typed?.old ?? saved }));
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => save(event.target.validity.valid),
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') event.currentTarget.blur();
      if (event.key === 'Escape') setDraft(null);
    },
  };
  if (type === 'datetime-local') {
    return <DateInput {...field} type={type} onChosen={() => save(true)} emptyText={emptyText} />;
  }
  return <Input {...field} type={type} />;
}
