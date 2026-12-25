import { formatUserOrigin } from '@ga-app/shared';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useReactors } from '../api';

/** Toggle with a count next to it; the count opens the list of people. */
export function ReactionButton({
  icon: Icon,
  label,
  count,
  active,
  disabled,
  onToggle,
  topicId,
  reactorsPath,
}: {
  icon: LucideIcon;
  label: string;
  count: number;
  active: boolean;
  disabled: boolean;
  onToggle: (active: boolean) => void;
  topicId: string;
  reactorsPath: string;
}) {
  const { t } = useTranslation();
  const [showing, setShowing] = useState(false);
  return (
    <div className="inline-flex items-center overflow-hidden rounded-lg border border-input-border">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        onClick={() => onToggle(!active)}
        className={cn(
          'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center disabled:cursor-default disabled:opacity-60',
          active ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-surface',
        )}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={t('topics.whoReacted', { count, label })}
        disabled={count === 0}
        onClick={() => setShowing(true)}
        className="min-h-11 min-w-11 cursor-pointer border-l border-input-border px-2 text-sm font-semibold text-foreground tabular-nums hover:bg-surface disabled:cursor-default"
      >
        {count}
      </button>
      {showing && (
        <ReactorsDialog
          title={label}
          topicId={topicId}
          path={reactorsPath}
          onClose={() => setShowing(false)}
        />
      )}
    </div>
  );
}

function ReactorsDialog({
  title,
  topicId,
  path,
  onClose,
}: {
  title: string;
  topicId: string;
  path: string;
  onClose: () => void;
}) {
  const errorMessage = useErrorMessage();
  const { config } = usePublicConfig();
  const reactors = useReactors(topicId, path);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>{title}</DialogTitle>
        {reactors.isLoading && <Skeleton className="mt-4 h-24 w-full" />}
        {reactors.error && <Alert variant="error">{errorMessage(reactors.error)}</Alert>}
        <ul className="mt-4 space-y-3">
          {reactors.data?.users.map((user) => (
            <li key={user.id} className="flex items-center gap-3 text-sm">
              <Avatar name={user.name} />
              <span>
                <span className="font-medium">{user.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatUserOrigin(user, config.usersOriginDisplay)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
