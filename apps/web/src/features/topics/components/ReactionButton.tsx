import { formatUserOrigin } from '@ga-app/shared';
import { type LucideIcon, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import type { ReactionTarget } from '../domain/reactions';
import { useReactors } from '../queries';

/** The icon votes, and the count opens the list of people. */
export function ReactionButton({
  icon: Icon,
  label,
  count,
  active,
  disabled,
  onToggle,
  target,
}: {
  icon: LucideIcon;
  label: string;
  count: number;
  active: boolean;
  disabled: boolean;
  onToggle: (active: boolean) => void;
  target: ReactionTarget;
}) {
  const { t } = useTranslation();
  const [showing, setShowing] = useState(false);
  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center font-bold',
        Icon === ThumbsUp ? 'text-success' : 'text-esn-pink-text',
      )}
    >
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={active}
        disabled={disabled}
        onClick={() => onToggle(!active)}
        className={cn(
          'inline-flex size-11 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-default disabled:opacity-60 sm:pointer-fine:size-9',
          'hover:bg-workspace',
        )}
      >
        <Icon className={cn('size-5', active && 'fill-current')} aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={t('topics.whoReacted', { count, label })}
        disabled={count === 0}
        onClick={() => setShowing(true)}
        className="-ms-1 min-h-11 min-w-9 cursor-pointer rounded-full pe-3 text-sm font-semibold tabular-nums hover:underline disabled:cursor-default disabled:no-underline sm:pointer-fine:min-h-9 sm:pointer-fine:min-w-7"
      >
        {count}
      </button>
      {showing && (
        <ReactorsDialog title={label} target={target} onClose={() => setShowing(false)} />
      )}
    </div>
  );
}

function ReactorsDialog({
  title,
  target,
  onClose,
}: {
  title: string;
  target: ReactionTarget;
  onClose: () => void;
}) {
  const { config } = usePublicConfig();
  const reactors = useReactors(target);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>{title}</DialogTitle>
        {!reactors.data && <NotLoaded error={reactors.error} className="mt-4 h-24" />}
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
