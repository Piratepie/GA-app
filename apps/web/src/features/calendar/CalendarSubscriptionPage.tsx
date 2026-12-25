import { Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackLink } from '@/components/layout/BackLink';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Disclosure, DisclosureList } from '@/components/ui/disclosure';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { IS_REHEARSAL } from '@/lib/basePath';
import { useErrorMessage } from '@/lib/useErrorMessage';
import {
  useCalendarSubscription,
  useStartCalendarSubscription,
  useStopCalendarSubscription,
} from './api';

export function CalendarSubscriptionPage() {
  const { t } = useTranslation();
  if (IS_REHEARSAL) return <Alert>{t('errors.NOT_IN_REHEARSAL')}</Alert>;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <BackLink to="/calendar">{t('calendar.back')}</BackLink>
        <h1 className="text-2xl font-bold tracking-tight">{t('calendar.subscribe.title')}</h1>
        <p className="mt-1 text-muted-foreground">{t('calendar.subscribe.intro')}</p>
      </div>
      <Subscription />
    </div>
  );
}

function GoodToKnow() {
  const { t } = useTranslation();
  return (
    <Disclosure title={t('calendar.subscribe.help.title')}>
      <ul className="list-disc space-y-2 pl-5 text-sm">
        <li>{t('calendar.subscribe.help.slow')}</li>
        <li>{t('calendar.subscribe.help.computer')}</li>
        <li>{t('calendar.subscribe.help.personal')}</li>
      </ul>
    </Disclosure>
  );
}

function Subscription() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { data, error } = useCalendarSubscription();
  const start = useStartCalendarSubscription();

  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-24 w-full" />;
  if (data.address) return <Address address={data.address} />;
  return (
    <div className="space-y-6">
      {start.error && <Alert variant="error">{errorMessage(start.error)}</Alert>}
      <Button disabled={start.isPending} onClick={() => start.mutate()}>
        {t(start.isPending ? 'calendar.subscribe.starting' : 'calendar.subscribe.start')}
      </Button>
      <DisclosureList>
        <GoodToKnow />
      </DisclosureList>
    </div>
  );
}

function Address({ address }: { address: string }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const stop = useStopCalendarSubscription();
  const [isStopping, setIsStopping] = useState(false);
  // Opens the calendar app of the device. Google wants the same form.
  const webcal = address.replace(/^https?:/, 'webcal:');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      notify(t('calendar.subscribe.copied'), 'success');
    } catch {
      notify(t('calendar.subscribe.copyFailed'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <a
          href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants()}
        >
          {t('calendar.subscribe.google')}
        </a>
        <a href={webcal} className={buttonVariants({ variant: 'outline' })}>
          {t('calendar.subscribe.other')}
        </a>
      </div>
      <DisclosureList>
        <GoodToKnow />
        <Disclosure title={t('calendar.subscribe.another')}>
          <div className="space-y-3">
            <Field
              id="subscribe-address"
              label={t('calendar.subscribe.address')}
              hint={t('calendar.subscribe.addressHint')}
            >
              <Input
                id="subscribe-address"
                value={address}
                readOnly
                onFocus={(event) => event.target.select()}
              />
            </Field>
            <Button variant="outline" onClick={() => void copy()}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              {t('calendar.subscribe.copy')}
            </Button>
          </div>
        </Disclosure>
        <Disclosure title={t('calendar.subscribe.stop')}>
          <div className="space-y-3">
            <p className="text-sm">{t('calendar.subscribe.stopText')}</p>
            <Button variant="outline" onClick={() => setIsStopping(true)}>
              {t('calendar.subscribe.stopButton')}
            </Button>
          </div>
        </Disclosure>
      </DisclosureList>
      <ConfirmDialog
        open={isStopping}
        title={t('calendar.subscribe.stopTitle')}
        description={t('calendar.subscribe.stopText')}
        confirmLabel={t('calendar.subscribe.stop')}
        destructive
        onClose={() => setIsStopping(false)}
        onConfirm={async () => {
          await stop.mutateAsync();
          notify(t('calendar.subscribe.stopped'));
        }}
      />
    </div>
  );
}
