import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { groupNavigation, type NavItem } from './navRegistry';

export function WorkspaceNav({
  items,
  onNavigate,
  inRail = false,
}: {
  items: readonly NavItem[];
  onNavigate?: () => void;
  inRail?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={inRail ? 'space-y-3' : 'grid items-start gap-x-3 gap-y-2 @min-[16rem]:grid-cols-2'}
    >
      {groupNavigation(items).map(({ title, links }) => {
        const label = title ? t(title) : undefined;
        return (
          <div key={title ?? 'home'} className="min-w-0">
            {label && (
              <p
                aria-hidden="true"
                className={cn(
                  'px-2 pb-0.5 text-xs font-bold wrap-anywhere',
                  inRail ? 'text-rail-muted' : 'text-muted-foreground',
                )}
              >
                {label}
              </p>
            )}
            <ul aria-label={label} className="space-y-0.5">
              {links.map(({ key, path, labelKey, icon: Icon }) => (
                <li key={key}>
                  <NavLink
                    to={path}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-11 items-center gap-2 rounded-control px-2.5 py-1 text-sm wrap-anywhere xl:pointer-fine:min-h-8',
                        inRail
                          ? isActive
                            ? 'bg-rail-selected font-bold text-rail-selected-foreground'
                            : 'text-rail-muted hover:bg-rail-active hover:text-rail-foreground'
                          : isActive
                            ? 'bg-accent-surface font-bold text-accent-foreground'
                            : 'text-foreground hover:bg-surface',
                      )
                    }
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{t(labelKey)}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
