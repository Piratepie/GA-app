import { Drama } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { REHEARSAL_HOME, useEndRehearsal, useRehearsalStatus, useStartRehearsal } from './queries';

/** Settings tab of the real app: start, start over and end the practice GA. */
export function RehearsalSettings() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const status = useRehearsalStatus();
  const start = useStartRehearsal();
  const end = useEndRehearsal();
  const [confirming, setConfirming] = useState<'startOver' | 'end' | null>(null);

  if (!status.data) return <NotLoaded error={status.error} />;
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
      <section aria-label={t('rehearsal.title')} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 basis-64 items-start gap-3 sm:gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-control bg-warning-surface text-warning-text">
              <Drama className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="font-bold" role="status">
                {start.isPending
                  ? t('rehearsal.starting')
                  : isRunning && startedAt
                    ? t('rehearsal.running', { date: formatDateTime(startedAt) })
                    : t('rehearsal.off')}
              </p>
              {!isRunning && (
                <p className="max-w-prose text-sm text-muted-foreground">{t('rehearsal.intro')}</p>
              )}
            </div>
          </div>
          {isRunning ? (
            <a href={REHEARSAL_HOME} className={buttonVariants()}>
              {t('rehearsal.open')}
            </a>
          ) : (
            <Button disabled={start.isPending} onClick={() => void startNow().catch(() => null)}>
              {t('rehearsal.start')}
            </Button>
          )}
        </div>
        {start.error && !confirming && <Alert variant="error">{errorMessage(start.error)}</Alert>}
      </section>

      {isRunning && (
        <ActionBar
          label={t('rehearsal.title')}
          more={[{ label: t('rehearsal.startOver'), onSelect: () => setConfirming('startOver') }]}
        >
          <ShareRehearsal />
          <Button variant="outline" onClick={() => setConfirming('end')}>
            {t('rehearsal.end')}
          </Button>
        </ActionBar>
      )}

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

function ShareRehearsal() {
  const { t } = useTranslation();
  const address = `${window.location.origin}${REHEARSAL_HOME}`;
  return (
    <DetailDialog title={t('rehearsal.shareTitle')} description={t('rehearsal.shareText')}>
      <a
        href={REHEARSAL_HOME}
        className="inline-flex min-h-11 items-center rounded-control bg-accent-surface px-3 py-2 text-sm font-semibold wrap-anywhere text-accent-foreground underline-offset-4 hover:underline"
      >
        {address}
      </a>
      <div className="w-fit rounded-control border border-border bg-white p-3">
        <QRCodeSVG value={address} size={144} title={t('rehearsal.qrTitle')} />
      </div>
      <p className="text-sm text-muted-foreground">{t('rehearsal.shareRights')}</p>
    </DetailDialog>
  );
}
