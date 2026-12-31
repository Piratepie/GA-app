import { X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { AppLogo } from './AppLogo';

/**
 * Every screen for the projector in the room: in the colours that people chose, with the logo and the name of the event
 * at the top, and one button to close it at the right. The buttons are for who runs the screen, so
 * they leave when the mouse has been still for a while.
 */
export function ProjectorFrame({
  eventName,
  onClose,
  actions,
  children,
}: {
  eventName: string | undefined;
  /** The page to go to, or what to do. */
  onClose: string | (() => void);
  /** Buttons that change what the room sees. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const isInUse = useIsInUse();
  const close = (
    <>
      <X className="h-4 w-4" aria-hidden="true" />
      {t('common.closeProjector')}
    </>
  );
  return (
    <div className="projector flex min-h-screen flex-col gap-5 bg-background p-4 text-foreground sm:p-6 lg:px-10 lg:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 pb-3">
        <div className="flex min-w-0 items-center gap-4">
          <AppLogo className="h-10 max-w-40" starClassName="h-10 w-10" />
          <p className="min-w-0 text-lg font-bold wrap-anywhere text-foreground">{eventName}</p>
        </div>
        <div
          className={cn(
            'flex flex-wrap gap-2 transition-opacity focus-within:opacity-100',
            !isInUse && 'opacity-0',
          )}
        >
          {actions}
          {typeof onClose === 'string' ? (
            <Link to={onClose} className={buttonVariants({ variant: 'outline' })}>
              {close}
            </Link>
          ) : (
            <Button variant="outline" onClick={onClose}>
              {close}
            </Button>
          )}
        </div>
      </header>
      <main className="flex flex-1 flex-col gap-8 [&_h1]:font-display">{children}</main>
    </div>
  );
}

/** Whether somebody moved the mouse or touched the screen in the last seconds. */
function useIsInUse(): boolean {
  const [isInUse, setIsInUse] = useState(true);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setIsInUse(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsInUse(false), 4000);
    };
    wake();
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, []);
  return isInUse;
}

/** While the content is on its way, or when it cannot come. */
export function ProjectorMessage({ children }: { children: ReactNode }) {
  return <h1 className="m-auto text-center text-3xl font-bold">{children}</h1>;
}
