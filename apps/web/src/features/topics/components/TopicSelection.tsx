import type { TopicSummaryDto } from '@ga-app/shared';
import { Archive, CirclePlay, CircleStop, type LucideIcon, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { type Column, ColumnName, rowsHead } from '@/components/ui/rows';
import { cn } from '@/lib/cn';
import { useNotifyError } from '@/lib/useNotifyError';
import { selectionActions } from '../domain/topic';
import { useTopicsAction } from '../queries';

const ICONS: Record<keyof ReturnType<typeof selectionActions>, LucideIcon> = {
  open: CirclePlay,
  close: CircleStop,
  archive: Archive,
  unarchive: Archive,
};
const LABELS = {
  open: 'topics.admin.open',
  close: 'topics.admin.close',
  archive: 'common.archive',
  unarchive: 'common.unarchive',
} as const;

/**
 * The first line of the topics: a box to select all of them beside the names of the columns. Once
 * some are selected, what can be done with them takes the place of the names.
 */
export function TopicSelection({
  topics,
  selected,
  onSelect,
  names: [first, ...others],
  columns,
}: {
  topics: readonly TopicSummaryDto[];
  selected: readonly TopicSummaryDto[];
  onSelect: (ids: readonly string[]) => void;
  names: readonly [Column, ...Column[]];
  /** The same grid as the rows have. */
  columns: string;
}) {
  const { t } = useTranslation();
  const notifyError = useNotifyError();
  const change = useTopicsAction();
  const [isDeleting, setIsDeleting] = useState(false);
  const isAll = selected.length === topics.length;
  const actions = selectionActions(selected);
  const shownActions = ['open', 'close', 'archive', 'unarchive'] as const;

  return (
    <div
      className={cn(
        rowsHead,
        'flex min-h-11 flex-wrap items-center gap-y-2 py-1',
        selected.length === 0 && ['lg:grid', columns],
      )}
    >
      <div className="flex items-center gap-3">
        <label className="flex min-h-9 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            ref={(box) => {
              if (box) box.indeterminate = selected.length > 0 && !isAll;
            }}
            checked={isAll}
            onChange={() => onSelect(isAll ? [] : topics.map(({ id }) => id))}
          />
          {/* With the names of the columns beside it, the box speaks for itself. */}
          <span className={cn(selected.length === 0 && 'lg:sr-only')}>
            {t('topics.selection.all')}
          </span>
        </label>
        {selected.length === 0 && <ColumnName column={first} />}
      </div>
      {selected.length === 0 &&
        others.map((column) => <ColumnName key={column.name} column={column} />)}
      <span role="status" className="text-foreground empty:hidden">
        {selected.length > 0 && t('topics.selection.count', { count: selected.length })}
      </span>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {shownActions.map((action) => {
            const ids = actions[action];
            const Icon = ICONS[action];
            return (
              ids.length > 0 && (
                <Button
                  key={action}
                  size="sm"
                  variant="outline"
                  disabled={change.isPending}
                  onClick={() =>
                    change.mutate(
                      { ids, action },
                      { onSuccess: () => onSelect([]), onError: notifyError },
                    )
                  }
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {t(LABELS[action])}
                </Button>
              )
            );
          })}
          <Button
            size="sm"
            variant="outline"
            disabled={change.isPending}
            onClick={() => setIsDeleting(true)}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {t('common.delete')}
          </Button>
        </div>
      )}
      {isDeleting && (
        <DeleteDialog
          title={t('topics.selection.deleteTitle', { count: selected.length })}
          description={t('topics.admin.deleteText')}
          onClose={() => setIsDeleting(false)}
          onDelete={async () => {
            await change.mutateAsync({ ids: selected.map(({ id }) => id), action: 'delete' });
            onSelect([]);
          }}
        />
      )}
    </div>
  );
}
