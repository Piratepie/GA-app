import { CalendarPlus, Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackLink } from '@/components/layout/BackLink';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
      <DisclosureList>
        <Disclosure title={t('calendar.subscribe.help.title')}>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            <li>{t('calendar.subscribe.help.slow')}</li>
            <li>{t('calendar.subscribe.help.computer')}</li>
            <li>{t('calendar.subscribe.help.personal')}</li>
          </ul>
        </Disclosure>
      </DisclosureList>
    </div>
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
    <div className="space-y-3">
      {start.error && <Alert variant="error">{errorMessage(start.error)}</Alert>}
      <Button disabled={start.isPending} onClick={() => start.mutate()}>
        {t(start.isPending ? 'calendar.subscribe.starting' : 'calendar.subscribe.start')}
      </Button>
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
    <section aria-labelledby="subscribe-how" className="space-y-3">
      <h2 id="subscribe-how" className="text-xl font-bold">
        {t('calendar.subscribe.howTitle')}
      </h2>
      <Card className="space-y-5 p-5">
        <div className="flex flex-wrap gap-2">
          <a
            href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants()}
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            {t('calendar.subscribe.google')}
          </a>
          <a href={webcal} className={buttonVariants({ variant: 'outline' })}>
            {t('calendar.subscribe.other')}
          </a>
        </div>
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
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void copy()}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            {t('calendar.subscribe.copy')}
          </Button>
          <Button variant="outline" onClick={() => setIsStopping(true)}>
            {t('calendar.subscribe.stop')}
          </Button>
        </div>
      </Card>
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
    </section>
  );
}
