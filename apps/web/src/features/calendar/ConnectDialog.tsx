import type { GoogleCalendarDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/lib/AuthContext';
import { GoogleCalendars, UnlinkDialog } from './GoogleCalendars';
import { DisconnectDialog, MyCalendar } from './MyCalendar';
import { useGoogleCalendars, useSubscription } from './queries';

export const ConnectPart = { Mine: 'mine', App: 'app' } as const;
export type ConnectPart = (typeof ConnectPart)[keyof typeof ConnectPart];

/**
 * The calendar beside other calendars: everybody connects their own, and the team can also bring a
 * Google Calendar in. A question takes the place of the window, not a place on top of it.
 */
export function ConnectDialog({
  part,
  onChangePart,
  onClose,
}: {
  part: ConnectPart;
  onChangePart: (part: ConnectPart) => void;
  onClose: () => void;
}) {
  const { can } = useAuth();
  return part === ConnectPart.App && can('calendar.manage') ? (
    <GoogleInAppDialog onBack={() => onChangePart(ConnectPart.Mine)} onClose={onClose} />
  ) : (
    <MyCalendarDialog
      onOpenGoogle={can('calendar.manage') ? () => onChangePart(ConnectPart.App) : undefined}
      onClose={onClose}
    />
  );
}

function MyCalendarDialog({
  onOpenGoogle,
  onClose,
}: {
  onOpenGoogle?: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // With the rows, so that a slow answer does not put the focus on what stands below them
  const isLoaded = Boolean(useSubscription().data);
  const [isStopping, setIsStopping] = useState(false);
  if (isStopping) return <DisconnectDialog onClose={() => setIsStopping(false)} />;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent bodyClassName="space-y-5">
        <div>
          <DialogTitle>{t('calendar.connect.title')}</DialogTitle>
          <DialogDescription className="pe-10">{t('calendar.connect.intro')}</DialogDescription>
        </div>
        <MyCalendar onStop={() => setIsStopping(true)} />
        {isLoaded && onOpenGoogle && (
          <Button variant="link" onClick={onOpenGoogle}>
            {t('calendar.google.open')}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function GoogleInAppDialog({ onBack, onClose }: { onBack: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const isLoaded = Boolean(useGoogleCalendars().data);
  const [unlinking, setUnlinking] = useState<GoogleCalendarDto | null>(null);
  if (unlinking) return <UnlinkDialog calendar={unlinking} onClose={() => setUnlinking(null)} />;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl" bodyClassName="space-y-4">
        <DialogTitle>{t('calendar.google.title')}</DialogTitle>
        <GoogleCalendars onUnlink={setUnlinking} />
        {isLoaded && (
          <Button variant="link" onClick={onBack}>
            {t('calendar.google.back')}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
