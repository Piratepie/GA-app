import { ChevronDown, Ellipsis } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { useMenu } from '@/lib/useMenu';
import { Button } from './button';

type MenuAction = { label: string; isDestructive?: boolean; disabled?: boolean } & (
  | { onSelect: () => void }
  | { to: string }
  | { downloadHref: string }
);

/**
 * The buttons to manage something. Pass the one or two that people use most as children, and the
 * rest as `more`, which opens as a menu. Put deleting last there.
 *
 * In a row or a small card use `isInRow`: the menu is then a round button at the right side, and
 * `label` is the name of that row.
 */
export function ActionBar({
  label,
  more,
  isInRow = false,
  children,
}: {
  label: string;
  /** Actions that somebody may not use can be `false`. */
  more: (MenuAction | false)[];
  isInRow?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const menuId = useId();
  const { container, button, isOpen, setIsOpen } = useMenu<HTMLDivElement>();
  const menu = useRef<HTMLUListElement>(null);
  const actions = more.filter((action) => action !== false);

  // Near the bottom of a phone, the last action would open below the screen.
  useEffect(() => {
    if (isOpen) menu.current?.scrollIntoView({ block: 'nearest' });
  }, [isOpen]);

  // Focus goes back to the button first, so that a dialog returns it there when it closes.
  const close = () => {
    setIsOpen(false);
    button.current?.focus();
  };

  return (
    <fieldset
      className={cn('relative flex flex-wrap gap-2', isInRow && 'ml-auto shrink-0')}
      aria-label={label}
    >
      {children}
      {actions.length > 0 && (
        <div ref={container} className="sm:relative">
          <Button
            ref={button}
            variant={isInRow ? 'ghost' : 'outline'}
            {...(isInRow && {
              size: 'icon',
              'aria-label': `${t('common.moreActions')}: ${label}`,
              title: t('common.moreActions'),
            })}
            aria-expanded={isOpen}
            aria-controls={menuId}
            onClick={() => setIsOpen(!isOpen)}
          >
            {isInRow ? (
              <Ellipsis className="h-5 w-5" aria-hidden="true" />
            ) : (
              <>
                {t('common.moreActions')}
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
          <ul
            ref={menu}
            id={menuId}
            hidden={!isOpen}
            className={cn(
              'absolute top-full z-40 mt-2 scroll-mb-20 rounded-xl border border-border bg-background p-2 shadow-xl',
              isInRow ? 'right-0 w-56' : 'inset-x-0 sm:right-auto sm:min-w-56',
            )}
          >
            {actions.map((action) => (
              <li key={action.label}>
                <MenuItem action={action} onChoose={close} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </fieldset>
  );
}

function MenuItem({ action, onChoose }: { action: MenuAction; onChoose: () => void }) {
  const className = cn(
    'flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-surface disabled:cursor-default disabled:opacity-50',
    action.isDestructive ? 'text-danger' : 'text-foreground',
  );
  if ('to' in action) {
    return (
      <Link to={action.to} className={className} onClick={onChoose}>
        {action.label}
      </Link>
    );
  }
  if ('downloadHref' in action) {
    return (
      <a href={action.downloadHref} className={className} onClick={onChoose}>
        {action.label}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={className}
      disabled={action.disabled}
      onClick={() => {
        onChoose();
        action.onSelect();
      }}
    >
      {action.label}
    </button>
  );
}
