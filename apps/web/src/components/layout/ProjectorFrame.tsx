import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { AppLogo } from './AppLogo';

/**
 * Every screen for the projector in the room: always light, with the logo and the name of the event
 * at the top, and one button to close it at the right.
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
  const close = (
    <>
      <X className="h-4 w-4" aria-hidden="true" />
      {t('common.closeProjector')}
    </>
  );
  return (
    <div className="projector light flex min-h-screen flex-col gap-5 bg-background p-4 text-foreground sm:p-6 lg:px-10 lg:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 pb-3">
        <div className="flex min-w-0 items-center gap-4">
          <AppLogo
            isOnDark={false}
            className="h-12 max-w-40 lg:h-16"
            starClassName="h-12 w-12 lg:h-16 lg:w-16"
          />
          <p className="min-w-0 text-lg font-bold wrap-anywhere text-foreground lg:text-2xl">
            {eventName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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
      <main className="flex flex-1 flex-col gap-8 [&_h1]:font-display [&_h2]:font-display">
        {children}
      </main>
    </div>
  );
}

/** While the content is on its way, or when it cannot come. */
export function ProjectorMessage({ children }: { children: ReactNode }) {
  return <h1 className="m-auto text-center text-3xl font-bold">{children}</h1>;
}
