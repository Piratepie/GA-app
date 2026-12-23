import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { REHEARSAL_HOME, useEndRehearsal, useRehearsalStatus, useStartRehearsal } from './api';

/** Settings tab of the real app: start, start over and end the practice GA. */
export function RehearsalSettings() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const status = useRehearsalStatus();
  const start = useStartRehearsal();
  const end = useEndRehearsal();
  const [confirming, setConfirming] = useState<'startOver' | 'end' | null>(null);

  if (status.isLoading) return <Skeleton className="h-64 w-full" />;
  if (!status.data) return <Alert variant="error">{errorMessage(status.error)}</Alert>;
  const { isRunning, startedAt } = status.data;

  const startNow = async () => {
    await start.mutateAsync();
    notify(t('rehearsal.started'), 'success');
  };
  const endNow = async () => {
    await end.mutateAsync();
    notify(t('rehearsal.ended'), 'success');
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('rehearsal.title')}</CardTitle>
          <CardDescription>{t('rehearsal.intro')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm font-semibold" role="status">
            {start.isPending
              ? t('rehearsal.starting')
              : isRunning && startedAt
                ? t('rehearsal.running', { date: formatDateTime(startedAt) })
                : t('rehearsal.off')}
          </p>
          {start.error && !confirming && <Alert variant="error">{errorMessage(start.error)}</Alert>}
          <div className="flex flex-wrap gap-2">
            {isRunning ? (
              <>
                <a href={REHEARSAL_HOME} className={buttonVariants()}>
                  {t('rehearsal.open')}
                </a>
                <Button variant="outline" onClick={() => setConfirming('startOver')}>
                  {t('rehearsal.startOver')}
                </Button>
                <Button variant="outline" onClick={() => setConfirming('end')}>
                  {t('rehearsal.end')}
                </Button>
              </>
            ) : (
              <Button disabled={start.isPending} onClick={() => void startNow().catch(() => null)}>
                {t('rehearsal.start')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {isRunning && <ShareCard />}

      <ConfirmDialog
        open={confirming === 'startOver'}
        title={t('rehearsal.startOverTitle')}
        description={t('rehearsal.startOverText')}
        confirmLabel={t('rehearsal.startOver')}
        destructive
        onConfirm={startNow}
        onClose={() => setConfirming(null)}
      />
      <ConfirmDialog
        open={confirming === 'end'}
        title={t('rehearsal.endTitle')}
        description={t('rehearsal.endText')}
        confirmLabel={t('rehearsal.end')}
        destructive
        onConfirm={endNow}
        onClose={() => setConfirming(null)}
      />
    </div>
  );
}

function ShareCard() {
  const { t } = useTranslation();
  const address = `${window.location.origin}${REHEARSAL_HOME}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('rehearsal.shareTitle')}</CardTitle>
        <CardDescription>{t('rehearsal.shareText')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-6">
        <div className="rounded-xl border border-border bg-white p-3">
          <QRCodeSVG value={address} size={144} title={t('rehearsal.qrTitle')} />
        </div>
        <div className="min-w-0 flex-1 basis-60 space-y-2 text-sm">
          <p className="font-semibold break-all">{address}</p>
          <p className="text-muted-foreground">{t('rehearsal.shareRights')}</p>
        </div>
      </CardContent>
    </Card>
  );
}
