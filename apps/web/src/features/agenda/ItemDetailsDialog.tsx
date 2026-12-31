import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { EditButton } from '@/components/ui/edit-button';
import { formatFullDay, formatPeriod } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AgendaItemDialog } from './AgendaItemDialog';
import { canDeleteItem } from './domain/deletable';
import { IconButton } from './IconButton';
import { DeleteItemDialog, type Moves } from './ItemActions';
import { ContextDialog, ItemDetails } from './ItemContext';
import { StateBadge } from './ItemRow';
import { ItemDuration } from './ItemTime';
import type { AgendaMutation } from './queries';
import type { AgendaTime } from './times';

/** Everything about one item: when, how long, what to read, and where to go. */
export function ItemDetailsDialog({
  item,
  number,
  time,
  eventId,
  agenda,
  change,
  canMove,
  onMove,
  onClose,
}: {
  item: AgendaItemDto;
  number: number;
  time: AgendaTime | undefined;
  eventId: string;
  agenda: AgendaDto;
  change: AgendaMutation;
  onClose: () => void;
} & Moves) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const top = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'details' | 'edit' | 'context' | 'delete'>('details');
  const back = () => setView('details');

  if (view === 'edit') return <AgendaItemDialog eventId={eventId} item={item} onClose={back} />;
  if (view === 'context') return <ContextDialog item={item} onClose={back} />;
  if (view === 'delete') {
    return <DeleteItemDialog item={item} change={change} onDeleted={onClose} onClose={back} />;
  }

  const isCurrent = item.id === agenda.currentItemId;
  const facts = [
    t('agenda.times.position', { number, total: agenda.items.length }),
    time?.startsAt && formatFullDay(time.startsAt, config.timezone),
  ];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-2xl"
        bodyClassName="space-y-5"
        // The first link is at the end, and focus there would scroll the times away.
        initialFocus={top}
        header={
          <div ref={top} tabIndex={-1} className="space-y-1.5 pb-1 outline-none">
            <p className="flex flex-wrap items-center gap-2 pe-10 text-sm text-muted-foreground">
              {facts.filter(Boolean).join(' · ')}
              <StateBadge item={item} state={isCurrent ? 'now' : null} />
            </p>
            <div className="flex items-start gap-1 pe-10">
              <DialogTitle className="pe-0 font-display text-2xl wrap-anywhere">
                {item.title}
              </DialogTitle>
              {agenda.canManage && <EditButton onClick={() => setView('edit')} />}
            </div>
            <p className="flex flex-wrap gap-x-2 text-sm tabular-nums empty:hidden">
              {time?.startsAt && (
                <span className="text-muted-foreground">
                  {formatPeriod(time.startsAt, null, config.timezone)}
                </span>
              )}
              <ItemDuration item={item} isCurrent={isCurrent} />
            </p>
          </div>
        }
        // For everybody else the agenda is only there to read.
        footer={
          agenda.canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <IconButton
                label={t('agenda.moveUp', { title: item.title })}
                icon={ArrowUp}
                disabled={!canMove(-1) || change.isPending}
                onClick={() => onMove(-1)}
              />
              <IconButton
                label={t('agenda.moveDown', { title: item.title })}
                icon={ArrowDown}
                disabled={!canMove(1) || change.isPending}
                onClick={() => onMove(1)}
              />
              <IconButton
                label={`${t('common.delete')}: ${item.title}`}
                icon={Trash2}
                disabled={!canDeleteItem(item)}
                onClick={() => setView('delete')}
              />
              <CopyLinkButton path={`/agenda?event=${eventId}&item=${item.id}`} to={item.title} />
              <div className="ms-auto flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  disabled={change.isPending}
                  onClick={() =>
                    change.mutate({ action: 'tick', id: item.id, isDone: !item.isDone })
                  }
                >
                  {t(item.isDone ? 'agenda.markNotDone' : 'agenda.markDone')}
                </Button>
                {!isCurrent && (
                  <Button
                    disabled={change.isPending}
                    aria-label={t('agenda.discussItem', { title: item.title })}
                    onClick={() => change.mutate({ action: 'current', itemId: item.id })}
                  >
                    {t('agenda.discuss')}
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        <ItemDetails
          item={item}
          canManage={agenda.canManage}
          onEditContext={() => setView('context')}
        />
      </DialogContent>
    </Dialog>
  );
}
