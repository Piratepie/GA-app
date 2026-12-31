import type { CalendarItemDto } from '@ga-app/shared';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { useDeleteCalendarEntry } from './queries';

type Entry = Pick<CalendarItemDto, 'id' | 'name'>;

/** Changing and deleting what the team wrote, on its page and in the window over the month. */
export function EntryActions({ entry, onDelete }: { entry: Entry; onDelete: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-1">
      <EditButton to={`/calendar/${entry.id}/edit`} />
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${t('common.delete')}: ${entry.name}`}
        title={t('common.delete')}
        aria-haspopup="dialog"
        onClick={onDelete}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

export function DeleteEntryDialog({
  entry: { id, name },
  onDeleted,
  onClose,
}: {
  entry: Entry;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const remove = useDeleteCalendarEntry(id);
  return (
    <DeleteDialog
      title={t('dashboard.deleteTitle', { name })}
      description={t('dashboard.deleteText')}
      onClose={onClose}
      onDelete={async () => {
        await remove.mutateAsync();
        onDeleted();
      }}
    />
  );
}
