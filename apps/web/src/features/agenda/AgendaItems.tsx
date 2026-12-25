import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { ArrowDown, ArrowUp, Check, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AgendaItemDialog } from './AgendaItemDialog';
import { useChangeAgenda } from './api';
import { ItemContext } from './ItemContext';
import { ItemLinks } from './ItemLinks';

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
  const [editing, setEditing] = useState<AgendaItemDto | null>(null);
  const [deleting, setDeleting] = useState<AgendaItemDto | null>(null);

  const move = (index: number, by: -1 | 1) => {
    const itemIds = agenda.items.map((item) => item.id);
    const [moved] = itemIds.splice(index, 1);
    if (moved) itemIds.splice(index + by, 0, moved);
    change.mutate({ action: 'order', itemIds });
  };

  return (
    <>
      <ol className="space-y-3">
        {agenda.items.map((item, index) => (
          <li key={item.id}>
            <ItemCard
              item={item}
              number={index + 1}
              isCurrent={item.id === agenda.currentItemId}
              isLinked={item.id === linkedId}
            >
              <CopyLinkButton path={`/agenda?event=${eventId}&item=${item.id}`} to={item.title} />
              {agenda.canManage && (
                <div className="flex flex-wrap items-center gap-1">
                  {item.id !== agenda.currentItemId && (
                    <Button
                      variant="outline"
                      size="sm"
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
                    disabled={index === agenda.items.length - 1 || change.isPending}
                    onClick={() => move(index, 1)}
                  />
                  <IconButton
                    label={`${t('common.edit')}: ${item.title}`}
                    icon={Pencil}
                    onClick={() => setEditing(item)}
                  />
                  <IconButton
                    label={`${t('common.delete')}: ${item.title}`}
                    icon={Trash2}
                    onClick={() => setDeleting(item)}
                  />
                </div>
              )}
            </ItemCard>
          </li>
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

function ItemCard({
  item,
  number,
  isCurrent,
  isLinked,
  children,
}: {
  item: AgendaItemDto;
  number: number;
  isCurrent: boolean;
  isLinked: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const planning = [
    item.startsAt && formatDateTime(item.startsAt, config.timezone),
    item.minutes && t('voting.control.minutes', { count: item.minutes }),
  ].filter(Boolean);
  return (
    <Card
      id={`item-${item.id}`}
      tabIndex={-1}
      aria-current={isCurrent ? 'step' : undefined}
      className={cn(
        'scroll-mt-24 space-y-2 p-4',
        isCurrent && 'border-2 border-primary',
        isLinked && 'ring-2 ring-primary',
      )}
    >
      <div className="flex items-start gap-3">
        <span className="shrink-0 font-semibold tabular-nums">{number}.</span>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="font-semibold break-words">{item.title}</h3>
          {planning.length > 0 && (
            <p className="text-sm text-muted-foreground">{planning.join(', ')}</p>
          )}
          {!isCurrent && item.description && (
            <p className="text-base break-words whitespace-pre-wrap">{item.description}</p>
          )}
          {!isCurrent && <ItemLinks item={item} />}
          <ItemContext item={item} />
        </div>
        {isCurrent && <Badge>{t('agenda.now')}</Badge>}
        {item.isDone && (
          <Badge variant="success">
            <Check className="h-3 w-3" aria-hidden="true" />
            {t('agenda.done')}
          </Badge>
        )}
      </div>
      {children}
    </Card>
  );
}
