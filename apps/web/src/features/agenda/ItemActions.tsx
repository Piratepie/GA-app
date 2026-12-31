import type { AgendaItemDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { AgendaItemDialog } from './AgendaItemDialog';
import { canDeleteItem } from './domain/deletable';
import type { AgendaMutation } from './queries';

/** What the chair gives an item that takes longer. */
const MORE_MINUTES = 5;

export interface Moves {
  canMove: (by: -1 | 1) => boolean;
  onMove: (by: -1 | 1) => void;
}

/** What the team does with an item, without opening it first. */
export function ItemActions({
  item,
  eventId,
  isCurrent,
  isNext,
  change,
  canMove,
  onMove,
}: {
  item: AgendaItemDto;
  eventId: string;
  isCurrent: boolean;
  /** The one to go on with, which has a button of its own. */
  isNext: boolean;
  change: AgendaMutation;
} & Moves) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'edit' | 'add' | 'delete' | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <ActionBar
        isInRow
        label={item.title}
        more={[
          { label: t('common.edit'), onSelect: () => setOpen('edit') },
          !isCurrent && {
            label: t('agenda.discuss'),
            onSelect: () => change.mutate({ action: 'current', itemId: item.id }),
          },
          isCurrent &&
            item.minutes !== null && {
              label: t('agenda.moreTime'),
              onSelect: () =>
                change.mutate({
                  action: 'patchItem',
                  item,
                  patch: { minutes: item.minutes === null ? null : item.minutes + MORE_MINUTES },
                  previous: {},
                }),
            },
          { label: t('agenda.addBelow'), onSelect: () => setOpen('add') },
          canMove(-1) && { label: t('agenda.up'), onSelect: () => onMove(-1) },
          canMove(1) && { label: t('agenda.down'), onSelect: () => onMove(1) },
          canDeleteItem(item) && {
            label: t('common.delete'),
            onSelect: () => setOpen('delete'),
            isDestructive: true,
          },
        ]}
      >
        {isNext && (
          <Button
            variant="outline"
            size="sm"
            aria-label={t('agenda.startWith', { title: item.title })}
            disabled={change.isPending}
            onClick={() => change.mutate({ action: 'current', itemId: item.id })}
          >
            {t('agenda.start')}
          </Button>
        )}
      </ActionBar>
      {open === 'edit' && <AgendaItemDialog eventId={eventId} item={item} onClose={close} />}
      {open === 'add' && (
        <AgendaItemDialog eventId={eventId} item={null} afterItemId={item.id} onClose={close} />
      )}
      {open === 'delete' && <DeleteItemDialog item={item} change={change} onClose={close} />}
    </>
  );
}

export function DeleteItemDialog({
  item,
  change,
  onDeleted,
  onClose,
}: {
  item: AgendaItemDto;
  change: AgendaMutation;
  onDeleted?: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <DeleteDialog
      title={t('agenda.deleteTitle', { title: item.title })}
      description={t('agenda.deleteText')}
      onDelete={async () => {
        await change.mutateAsync({ action: 'deleteItem', id: item.id });
        onDeleted?.();
      }}
      onClose={onClose}
    />
  );
}
