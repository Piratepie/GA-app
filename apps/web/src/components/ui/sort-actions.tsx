import type { UseMutationResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNotifyError } from '@/lib/useNotifyError';
import { ActionBar } from './action-bar';

/** The menu of one thing in a list that people put in order: edit, move up or down, delete. */
export function SortActions({
  name,
  previousId,
  nextId,
  swap,
  edit,
  onDelete,
}: {
  name: string;
  /** What it changes places with. The first one has nothing above it, and the last nothing below. */
  previousId: string | undefined;
  nextId: string | undefined;
  swap: Pick<UseMutationResult<unknown, Error, string>, 'mutate' | 'isPending'>;
  edit: { onSelect: () => void } | { to: string; editor: true };
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const notifyError = useNotifyError();
  const move = (otherId: string | undefined, label: string) =>
    otherId !== undefined && {
      label,
      disabled: swap.isPending,
      onSelect: () => swap.mutate(otherId, { onError: notifyError }),
    };
  return (
    <ActionBar
      isInRow
      label={name}
      more={[
        { label: t('common.edit'), ...edit },
        move(previousId, t('dashboard.links.up', { name })),
        move(nextId, t('dashboard.links.down', { name })),
        { label: t('common.delete'), onSelect: onDelete, isDestructive: true },
      ]}
    />
  );
}
