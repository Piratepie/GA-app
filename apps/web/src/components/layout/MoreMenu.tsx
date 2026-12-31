import { Ellipsis } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { cn } from '@/lib/cn';
import { useMenu } from '@/lib/useMenu';
import type { NavItem } from './navRegistry';
import { WorkspaceNav } from './WorkspaceNav';

/** Destinations that don't have a place in the phone's bar. */
export function MoreMenu({ items }: { items: NavItem[] }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const listId = useId();
  const { container, button, isOpen, setIsOpen } = useMenu<HTMLDivElement>();
  const isHere = items.some(({ path }) => pathname === path || pathname.startsWith(`${path}/`));

  if (items.length === 0) return null;
  return (
    <div ref={container} className="flex min-w-0 flex-1">
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'flex min-h-11 w-full cursor-pointer flex-col items-center justify-center rounded-control px-1 py-0.5 text-[0.8125rem] font-medium',
          isHere || isOpen
            ? 'font-semibold text-rail-foreground'
            : 'text-rail-muted hover:text-rail-foreground',
        )}
      >
        <span className="px-3 py-0.5">
          <Ellipsis className="size-[1.125rem] shrink-0" aria-hidden="true" />
        </span>
        <span className="max-w-full truncate">{t('nav.more')}</span>
      </button>
      <div
        id={listId}
        hidden={!isOpen}
        className="@container absolute inset-x-2 bottom-full z-50 mb-1.5 max-h-[min(68dvh,28rem)] overflow-y-auto overscroll-contain rounded-xl bg-background p-2.5 text-foreground shadow-lg ring-1 ring-border"
      >
        <WorkspaceNav items={items} onNavigate={() => setIsOpen(false)} />
      </div>
    </div>
  );
}
