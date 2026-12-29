import type { UseMutationResult } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { FormDialog } from '@/components/ui/form-dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useNotifyError } from '@/lib/useNotifyError';

/** Categories and events: a name and a little more, and they can be put away or deleted. */
type Kind = 'categories' | 'events';

export function ArchivableHead({
  kind,
  showsArchived,
  onShowArchived,
  onAdd,
  children,
}: {
  kind: Kind;
  showsArchived: boolean;
  onShowArchived: (shows: boolean) => void;
  onAdd: () => void;
  /** More to do, before the button that adds one. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-h-11 items-center gap-2">
        <Switch id={id} checked={showsArchived} onCheckedChange={onShowArchived} />
        <Label htmlFor={id}>{t('common.showArchived')}</Label>
      </div>
      <div className="flex flex-wrap gap-2">
        {children}
        <Button onClick={onAdd}>
          <Plus className="size-4" aria-hidden="true" />
          {t(`configurations.${kind}.add`)}
        </Button>
      </div>
    </div>
  );
}

/** Adds one, or changes, archives or deletes the one that is there. */
export function ArchivableDialog<TInput>({
  kind,
  entry,
  input,
  save,
  archive,
  remove,
  onClose,
  children,
}: {
  kind: Kind;
  entry: { id: string; name: string; archivedAt: string | null } | null;
  input: TInput;
  save: UseMutationResult<unknown, Error, TInput>;
  archive: UseMutationResult<unknown, Error, { id: string; isArchived: boolean }>;
  remove: UseMutationResult<unknown, Error, string>;
  onClose: () => void;
  /** The fields. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const notifyError = useNotifyError();
  const [isDeleting, setIsDeleting] = useState(false);

  const submit = async () => {
    await save.mutateAsync(input);
    notify(t(`configurations.${kind}.${entry ? 'updated' : 'created'}`), 'success');
  };

  if (entry && isDeleting) {
    return (
      <DeleteDialog
        title={t(`configurations.${kind}.deleteTitle`)}
        description={t(`configurations.${kind}.deleteDescription`, { name: entry.name })}
        onDelete={async () => {
          await remove.mutateAsync(entry.id);
          notify(t(`configurations.${kind}.deleted`), 'success');
        }}
        onClose={onClose}
      />
    );
  }
  return (
    <FormDialog
      title={t(`configurations.${kind}.${entry ? 'edit' : 'add'}`)}
      submitLabel={t(entry ? 'common.save' : 'common.create')}
      onSubmit={submit}
      onClose={onClose}
    >
      {children}
      {entry && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="ghost"
            disabled={archive.isPending}
            onClick={() =>
              archive.mutate(
                { id: entry.id, isArchived: !entry.archivedAt },
                {
                  onSuccess: () => {
                    const done = entry.archivedAt ? 'unarchivedMsg' : 'archivedMsg';
                    notify(t(`configurations.${kind}.${done}`), 'success');
                    onClose();
                  },
                  onError: notifyError,
                },
              )
            }
          >
            {t(entry.archivedAt ? 'common.unarchive' : 'common.archive')}
          </Button>
          <Button variant="destructive" onClick={() => setIsDeleting(true)}>
            {t('common.delete')}
          </Button>
        </div>
      )}
    </FormDialog>
  );
}
