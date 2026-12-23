import { Ellipsis } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router';
import { cn } from '@/lib/cn';
import type { NavItem } from './navRegistry';

/** The part of the menu that has no place in the bar. */
export function MoreMenu({ items, variant }: { items: NavItem[]; variant: 'phone' | 'laptop' }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const listId = useId();
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const isPhone = variant === 'phone';
  const isHere = items.some(({ path }) => pathname === path || pathname.startsWith(`${path}/`));

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  if (items.length === 0) return null;
  return (
    <div ref={container} className={cn(isPhone ? 'flex flex-auto' : 'relative')}>
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'cursor-pointer rounded-lg font-medium transition-colors',
          isPhone
            ? 'flex min-h-11 min-w-11 flex-auto flex-col items-center justify-center gap-0.5 px-1 py-1 text-[11px]'
            : 'inline-flex min-h-11 items-center gap-2 px-2.5 py-2 text-sm xl:px-3',
          isHere
            ? 'bg-primary font-semibold text-primary-foreground'
            : 'text-foreground hover:bg-surface',
        )}
      >
        <Ellipsis
          className={isPhone ? 'h-5 w-5 shrink-0' : 'h-4 w-4 shrink-0'}
          aria-hidden="true"
        />
        <span>{t('nav.more')}</span>
      </button>
      <ul
        id={listId}
        hidden={!isOpen}
        className={cn(
          'absolute z-50 rounded-xl border border-border bg-background p-2 shadow-xl',
          isPhone ? 'inset-x-2 bottom-full mb-2' : 'top-full right-0 mt-2 min-w-56',
        )}
      >
        {items.map(({ key, path, labelKey, icon: Icon }) => (
          <li key={key}>
            <NavLink
              to={path}
              onClick={() => setIsOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                  isActive
                    ? 'bg-primary font-semibold text-primary-foreground'
                    : 'text-foreground hover:bg-surface',
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {t(labelKey)}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
