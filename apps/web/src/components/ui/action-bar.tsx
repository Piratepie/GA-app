import { ChevronDown, Ellipsis, type LucideIcon } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EditorLink } from '@/components/layout/editor-route';
import { cn } from '@/lib/cn';
import { useMenu } from '@/lib/useMenu';
import { Button } from './button';

type MenuAction = {
  label: string;
  icon?: LucideIcon;
  isDestructive?: boolean;
  disabled?: boolean;
  /** The heading above it, which actions after each other share. For a long menu. */
  group?: string;
} & ({ onSelect: () => void } | { to: string; editor?: boolean } | { downloadHref: string });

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
  align = 'start',
  children,
}: {
  label: string;
  /** Actions that somebody may not use, or that make no sense now, are left out. */
  more: (MenuAction | false | undefined)[];
  isInRow?: boolean;
  /** Right-aligned toolbars anchor their menu to the trailing button. */
  align?: 'start' | 'end';
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const menuId = useId();
  const { container, button, isOpen, setIsOpen } = useMenu<HTMLDivElement>();
  const menu = useRef<HTMLUListElement>(null);
  const actions = more.filter((action) => action !== false && action !== undefined);
  const isEndAligned = isInRow || align === 'end';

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
      className={cn(
        'relative flex min-w-0 flex-wrap gap-2',
        isInRow && 'ms-auto max-w-full shrink-0',
      )}
      aria-label={label}
    >
      {children}
      {actions.length > 0 && (
        <div ref={container} className={isEndAligned ? 'relative' : 'sm:relative'}>
          <Button
            ref={button}
            variant={isInRow ? 'ghost' : 'outline'}
            size={isInRow ? 'icon' : 'header'}
            aria-label={isInRow ? `${t('common.moreActions')}: ${label}` : t('common.moreActions')}
            title={t('common.moreActions')}
            aria-expanded={isOpen}
            aria-controls={menuId}
            onClick={() => setIsOpen(!isOpen)}
          >
            {isInRow ? (
              <Ellipsis className="h-5 w-5" aria-hidden="true" />
            ) : (
              <>
                <Ellipsis className="size-5 sm:hidden" aria-hidden="true" />
                <span className="hidden sm:inline">{t('common.moreActions')}</span>
                <ChevronDown className="hidden size-4 sm:block" aria-hidden="true" />
              </>
            )}
          </Button>
          <ul
            ref={menu}
            id={menuId}
            hidden={!isOpen}
            className={cn(
              'absolute top-full z-40 mt-2 scroll-mb-20 rounded-xl bg-background p-1.5 shadow-lg ring-1 ring-border',
              // On a short page, room to scroll the last action above the bar at the bottom.
              'after:absolute after:top-full after:h-20 after:w-px xl:after:hidden',
              isEndAligned
                ? 'end-0 w-64 max-w-[calc(100vw-2rem)]'
                : 'start-0 w-64 max-w-[calc(100vw-2rem)]',
            )}
          >
            {actions.map((action, index) => (
              <li
                key={action.label}
                className={cn(
                  // Away from the rest, so that nobody hits it by accident.
                  action.isDestructive &&
                    index > 0 &&
                    !actions[index - 1]?.isDestructive &&
                    'mt-1.5 border-t border-border pt-1.5',
                )}
              >
                {action.group && action.group !== actions[index - 1]?.group && (
                  <p
                    className={cn(
                      'px-2.5 pb-1 text-sm text-muted-foreground',
                      index > 0 && 'mt-1.5 border-t border-border pt-2.5',
                    )}
                  >
                    {action.group}
                  </p>
                )}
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
    'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control px-2.5 py-1.5 sm:pointer-fine:min-h-9 text-start text-sm font-medium hover:bg-workspace disabled:cursor-default disabled:opacity-50',
    action.isDestructive ? 'text-danger' : 'text-foreground',
  );
  const Icon = action.icon;
  const content = (
    <>
      {Icon && <Icon className="size-4 shrink-0 opacity-75" aria-hidden="true" />}
      <span className="min-w-0">{action.label}</span>
    </>
  );
  if ('to' in action) {
    const ActionLink = action.editor ? EditorLink : Link;
    return (
      <ActionLink to={action.to} className={className} onClick={onChoose}>
        {content}
      </ActionLink>
    );
  }
  if ('downloadHref' in action) {
    return (
      <a href={action.downloadHref} className={className} onClick={onChoose}>
        {content}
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
      {content}
    </button>
  );
}
