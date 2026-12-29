import { LogOut, UserRound } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { Avatar } from '@/components/ui/avatar';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { useMenu } from '@/lib/useMenu';

const ITEM =
  'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-start text-sm font-semibold hover:bg-workspace';

/** Your name, with your profile and signing out behind it. It opens upwards from the sidebar. */
export function AccountMenu({ name }: { name: string }) {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const menuId = useId();
  const { container, button, isOpen, setIsOpen } = useMenu<HTMLDivElement>();

  const signOut = async () => {
    setIsOpen(false);
    await logout();
    navigate('/auth', { replace: true });
  };

  return (
    <div ref={container} className="relative min-w-0 xl:flex-1">
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'flex h-11 w-full min-w-11 cursor-pointer items-center justify-center gap-2 rounded-control px-1 hover:bg-rail-active xl:justify-start',
          pathname === '/profile'
            ? 'bg-rail-selected text-rail-selected-foreground hover:bg-rail-selected'
            : isOpen && 'bg-rail-active',
        )}
      >
        <Avatar name={name} className="size-8 bg-rail-active text-rail-foreground" />
        <span className="sr-only">{t('nav.account', { name })}</span>
        <span
          className="hidden min-w-0 truncate text-sm font-semibold xl:inline"
          aria-hidden="true"
        >
          {name}
        </span>
      </button>
      <ul
        id={menuId}
        hidden={!isOpen}
        className="absolute end-0 top-full z-50 mt-2 w-52 rounded-xl bg-background p-1.5 text-foreground shadow-lg ring-1 ring-border xl:top-auto xl:bottom-full xl:mt-0 xl:mb-2"
      >
        <li>
          <Link to="/profile" className={ITEM} onClick={() => setIsOpen(false)}>
            <UserRound className="size-4" aria-hidden="true" />
            {t('nav.profile')}
          </Link>
        </li>
        <li>
          <button type="button" className={ITEM} onClick={() => void signOut()}>
            <LogOut className="size-4" aria-hidden="true" />
            {t('common.signOut')}
          </button>
        </li>
      </ul>
    </div>
  );
}
