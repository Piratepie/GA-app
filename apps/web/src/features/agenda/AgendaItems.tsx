import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { ActionBar } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { cn } from '@/lib/cn';
import { formatDate, formatPeriod } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AgendaItemDialog } from './AgendaItemDialog';
import { useChangeAgenda } from './api';
import { EditContextButton, ItemDetails } from './ItemContext';
import { plannedTimes } from './times';

export function AgendaItems({
  agenda,
  eventId,
  linkedId,
}: {
  agenda: AgendaDto;
  eventId: string;
  /** The item a link points at. */
  linkedId: string | null;
}) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const [editing, setEditing] = useState<AgendaItemDto | null>(null);
  const [deleting, setDeleting] = useState<AgendaItemDto | null>(null);

  // An item without a time belongs to the day of the one before it.
  let day = '';
  const times = plannedTimes(agenda.items);
  const rows = agenda.items.map((item, index) => {
    const itemDay = item.startsAt ? formatDate(item.startsAt, config.timezone) : day;
    const isNewDay = itemDay !== day;
    day = itemDay;
    const { startsAt, endsAt } = times[index] ?? {};
    const time = startsAt ? formatPeriod(startsAt, endsAt ?? null, config.timezone) : null;
    return { item, time, newDay: isNewDay ? day : null };
  });

  const move = (index: number, by: -1 | 1) => {
    const itemIds = agenda.items.map((item) => item.id);
    const [moved] = itemIds.splice(index, 1);
    if (moved) itemIds.splice(index + by, 0, moved);
    change.mutate({ action: 'order', itemIds });
  };

  return (
    <>
      <h2 className="sr-only">{t('agenda.programme')}</h2>
      {/* One list for all days, so that an item stays open when it moves to another day. */}
      <ol className="divide-y divide-border rounded-xl border border-border bg-background [&>:first-child_:is(details,summary)]:rounded-t-xl [&>:last-child_:is(details,summary)]:rounded-b-xl">
        {rows.map(({ item, time, newDay }, index) => (
          <ItemRow
            key={item.id}
            item={item}
            number={index + 1}
            time={time}
            newDay={newDay}
            isCurrent={item.id === agenda.currentItemId}
            isLinked={item.id === linkedId}
          >
            {agenda.canManage && (
              <div className="flex flex-wrap items-center gap-1">
                {item.id !== agenda.currentItemId && (
                  <Button
                    variant="outline"
                    disabled={change.isPending}
                    aria-label={t('agenda.discussItem', { title: item.title })}
                    onClick={() => change.mutate({ action: 'current', itemId: item.id })}
                  >
                    {t('agenda.discuss')}
                  </Button>
                )}
                <IconButton
                  label={t('agenda.moveUp', { title: item.title })}
                  icon={ArrowUp}
                  disabled={index === 0 || change.isPending}
                  onClick={() => move(index, -1)}
                />
                <IconButton
                  label={t('agenda.moveDown', { title: item.title })}
                  icon={ArrowDown}
                  disabled={index === rows.length - 1 || change.isPending}
                  onClick={() => move(index, 1)}
                />
              </div>
            )}
            {item.canEditContext && <EditContextButton item={item} />}
            <CopyLinkButton path={`/agenda?event=${eventId}&item=${item.id}`} to={item.title} />
            {agenda.canManage && (
              <ActionBar
                isInRow
                label={item.title}
                more={[
                  { label: t('common.edit'), onSelect: () => setEditing(item) },
                  {
                    label: t('common.delete'),
                    onSelect: () => setDeleting(item),
                    isDestructive: true,
                  },
                ]}
              />
            )}
          </ItemRow>
        ))}
      </ol>
      {editing && (
        <AgendaItemDialog eventId={eventId} item={editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('agenda.deleteTitle', { title: deleting?.title })}
        description={t('agenda.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={async () => {
          if (deleting) await change.mutateAsync({ action: 'deleteItem', id: deleting.id });
        }}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

function IconButton({
  label,
  icon: Icon,
  ...props
}: {
  label: string;
  icon: typeof ArrowUp;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button variant="ghost" size="icon" aria-label={label} {...props}>
      <Icon className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}

/** One line per item. It opens in place for the rest. */
function ItemRow({
  item,
  number,
  time,
  newDay,
  isCurrent,
  isLinked,
  children,
}: {
  item: AgendaItemDto;
  number: number;
  /** From when until when, if that is planned. */
  time: string | null;
  /** The day, for the first item of it. */
  newDay: string | null;
  isCurrent: boolean;
  isLinked: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  // Until somebody opens or closes it, a link decides.
  const [toggled, setToggled] = useState<boolean | null>(null);
  const isOpen = toggled ?? isLinked;
  const vote = !config.hideVoting && item.votingSession?.name;
  const facts = [
    time ?? (item.minutes && t('voting.control.minutes', { count: item.minutes })),
    vote && t('agenda.itemVote'),
  ].filter(Boolean);
  return (
    <li
      id={`item-${item.id}`}
      tabIndex={-1}
      aria-current={isCurrent ? 'step' : undefined}
      className="scroll-mt-24"
    >
      {newDay && (
        <h2 className="border-b border-border px-4 pt-4 pb-2 font-sans text-sm font-semibold text-muted-foreground">
          {newDay}
        </h2>
      )}
      <details
        open={isOpen}
        onToggle={(event) => setToggled(event.currentTarget.open)}
        className={cn(isCurrent && 'bg-surface', isLinked && 'ring-2 ring-primary ring-inset')}
      >
        <summary className="-outline-offset-2 flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-surface">
          <span
            className={cn(
              'w-6 shrink-0 self-start pt-0.5 text-right tabular-nums',
              item.isDone && 'text-muted-foreground',
            )}
          >
            {number}.
          </span>
          <span className="min-w-0 flex-1">
            <h3
              className={cn(
                'text-base break-words',
                item.isDone ? 'text-muted-foreground' : 'font-semibold',
              )}
            >
              {item.title}
            </h3>
            {!item.isDone && facts.length > 0 && (
              <span className="block text-sm text-muted-foreground">{facts.join(' · ')}</span>
            )}
          </span>
          {isCurrent && <Badge variant="default">{t('agenda.now')}</Badge>}
          {item.isDone && (
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <Check className="h-4 w-4" aria-hidden="true" />
              {t('agenda.done')}
            </span>
          )}
        </summary>
        <div className="space-y-3 pr-4 pb-4 pl-13">
          {isOpen && <ItemDetails item={item} />}
          <div className="flex flex-wrap items-center gap-2">{children}</div>
        </div>
      </details>
    </li>
  );
}
