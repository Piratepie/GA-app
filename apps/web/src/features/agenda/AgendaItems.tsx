import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { ActionBar } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { formatDate, formatPeriod, formatWeekday } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AgendaItemDialog } from './AgendaItemDialog';
import { useChangeAgenda } from './api';
import { EditContextButton, ItemDetails } from './ItemContext';
import { agendaDays, agendaTimes } from './times';

export function AgendaItems({
  agenda,
  eventId,
  linkedId,
  chosenItemId,
  onChooseItem,
}: {
  agenda: AgendaDto;
  eventId: string;
  /** The item a link points at. */
  linkedId: string | null;
  /** The day of this item is shown. */
  chosenItemId: string | null;
  onChooseItem: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const [editing, setEditing] = useState<AgendaItemDto | null>(null);
  const [deleting, setDeleting] = useState<AgendaItemDto | null>(null);

  const times = agendaTimes(agenda);
  const { days, shown, rows } = agendaDays(agenda, config.timezone, chosenItemId);

  /** Changes places with the item above or below it, and the screen follows to another day. */
  const move = (row: number, by: -1 | 1) => {
    const from = rows[row]?.index ?? 0;
    const to = rows[row + by]?.index ?? from + by;
    const itemIds = agenda.items.map((item) => item.id);
    const [moved] = itemIds.splice(from, 1);
    if (!moved) return;
    itemIds.splice(to, 0, moved);
    onChooseItem(moved);
    change.mutate({ action: 'order', itemIds });
  };

  /**
   * An item with a time cannot leave its day, and the first one of a day stays first. Otherwise the
   * items without a time, which follow the one before them, would end up on another day.
   */
  const canMove = (row: number, by: -1 | 1) => {
    const { item, index = 0 } = rows[row] ?? {};
    if (!agenda.items[index + by]) return false;
    return !item?.startsAt || (rows[row + by] !== undefined && (row > 0 || index === 0));
  };

  const timeText = (index: number) => {
    const { startsAt, endsAt = null } = times[index] ?? {};
    if (!startsAt) return null;
    // An item that was taken up on another day than planned also says which day.
    const isOtherDay = shown !== null && formatDate(startsAt, config.timezone) !== shown;
    return formatPeriod(startsAt, endsAt, config.timezone, isOtherDay);
  };

  const list = (
    <ol className="divide-y divide-border rounded-xl border border-border bg-background [&>:first-child_:is(details,summary)]:rounded-t-xl [&>:last-child_:is(details,summary)]:rounded-b-xl">
      {rows.map(({ item, index }, row) => (
        <ItemRow
          key={item.id}
          item={item}
          number={index + 1}
          time={timeText(index)}
          newDay={row === 0 ? shown : null}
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
                disabled={!canMove(row, -1) || change.isPending}
                onClick={() => move(row, -1)}
              />
              <IconButton
                label={t('agenda.moveDown', { title: item.title })}
                icon={ArrowDown}
                disabled={!canMove(row, 1) || change.isPending}
                onClick={() => move(row, 1)}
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
  );

  return (
    <>
      <h2 className="sr-only">{t('agenda.programme')}</h2>
      {days.length > 1 ? (
        <Tabs
          value={shown ?? ''}
          onValueChange={(day) =>
            onChooseItem(days.find((entry) => entry.day === day)?.firstItemId ?? null)
          }
        >
          <TabsList>
            {days.map(({ day, date }) => (
              <TabsTrigger key={day} value={day ?? ''}>
                {formatWeekday(date, config.timezone)}
              </TabsTrigger>
            ))}
          </TabsList>
          {/* One panel for all days, so that an item stays open when it moves to another day. */}
          <TabsContent value={shown ?? ''}>{list}</TabsContent>
        </Tabs>
      ) : (
        list
      )}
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
  /** From when until when, if that is known. */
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
