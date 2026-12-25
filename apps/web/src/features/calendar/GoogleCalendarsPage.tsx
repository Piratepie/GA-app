import {
  type CalendarEntryType,
  CalendarEntryTypeSchema,
  type GoogleCalendarDto,
  type LinkGoogleCalendarInput,
} from '@ga-app/shared';
import { type ComponentProps, type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackLink } from '@/components/layout/BackLink';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Disclosure, DisclosureList } from '@/components/ui/disclosure';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import {
  useGoogleCalendars,
  useLabelGoogleCalendar,
  useLinkGoogleCalendar,
  useRefreshGoogleCalendar,
  useUnlinkGoogleCalendar,
} from './api';

export function GoogleCalendarsPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  if (!can('calendar.manage')) return <Alert variant="error">{t('errors.FORBIDDEN')}</Alert>;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <BackLink to="/calendar">{t('calendar.back')}</BackLink>
        <h1 className="text-2xl font-bold tracking-tight">{t('calendar.google.title')}</h1>
        <p className="mt-1 text-muted-foreground">{t('calendar.google.intro')}</p>
      </div>
      <LinkedCalendars />
      <LinkForm />
    </div>
  );
}

function LinkedCalendars() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { data, error } = useGoogleCalendars();
  const unlink = useUnlinkGoogleCalendar();
  const [unlinking, setUnlinking] = useState<GoogleCalendarDto | null>(null);

  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-24 w-full" />;
  return (
    <section aria-labelledby="google-linked" className="space-y-3">
      <h2 id="google-linked" className="text-xl font-bold">
        {t('calendar.google.linked')}
      </h2>
      {data.calendars.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('calendar.google.none')}</p>
      )}
      <EntryList>
        {data.calendars.map((calendar) => (
          <li key={calendar.id}>
            <CalendarRow calendar={calendar} onUnlink={() => setUnlinking(calendar)} />
          </li>
        ))}
      </EntryList>
      <ConfirmDialog
        open={unlinking !== null}
        title={t('calendar.google.unlinkTitle', { name: unlinking?.name ?? '' })}
        description={t('calendar.google.unlinkText')}
        confirmLabel={t('calendar.google.unlink')}
        destructive
        onClose={() => setUnlinking(null)}
        onConfirm={() => (unlinking ? unlink.mutateAsync(unlinking.id) : Promise.resolve())}
      />
    </section>
  );
}

function CalendarRow({
  calendar: { id, name, type, refreshedAt, problem },
  onUnlink,
}: {
  calendar: GoogleCalendarDto;
  onUnlink: () => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const refresh = useRefreshGoogleCalendar();
  const label = useLabelGoogleCalendar();
  return (
    <EntryRow
      title={name}
      headingLevel={3}
      facts={[
        t('calendar.google.refreshedAt', { date: formatDateTime(refreshedAt, config.timezone) }),
      ]}
      actions={
        <>
          <TypeSelect
            aria-label={t('calendar.google.labelOf', { name })}
            className="w-auto"
            value={label.isPending ? label.variables.type : type}
            // Not disabled while it saves, or somebody with a keyboard loses their place
            onChange={(chosen) =>
              label.mutate(
                { id, type: chosen },
                {
                  onSuccess: () => notify(t('calendar.google.labelled', { name })),
                  onError: (err) => notify(errorMessage(err), 'error'),
                },
              )
            }
          />
          <Button
            size="sm"
            variant="outline"
            aria-label={t('calendar.google.refreshOf', { name })}
            disabled={refresh.isPending}
            onClick={() =>
              refresh.mutate(id, {
                // What is wrong shows in the row
                onSuccess: (result) =>
                  !result.problem && notify(t('calendar.google.refreshed', { name })),
                onError: (err) => notify(errorMessage(err), 'error'),
              })
            }
          >
            {t('calendar.google.refresh')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            aria-label={t('calendar.google.unlinkOf', { name })}
            onClick={onUnlink}
          >
            {t('calendar.google.unlink')}
          </Button>
        </>
      }
    >
      {problem && <Alert variant="warning">{t(`calendar.google.problems.${problem}`)}</Alert>}
    </EntryRow>
  );
}

function TypeSelect({
  onChange,
  ...props
}: Omit<ComponentProps<typeof Select>, 'onChange'> & {
  onChange: (type: CalendarEntryType) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select
      onChange={(event) => onChange(CalendarEntryTypeSchema.parse(event.target.value))}
      {...props}
    >
      {CalendarEntryTypeSchema.options.map((type) => (
        <option key={type} value={type}>
          {t(`calendar.types.${type}`)}
        </option>
      ))}
    </Select>
  );
}

const EMPTY: LinkGoogleCalendarInput = { name: '', address: '', type: 'EVENT' };

function LinkForm() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const link = useLinkGoogleCalendar();
  const [form, setForm] = useState(EMPTY);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    link.mutate(form, {
      onSuccess: ({ name }) => {
        setForm(EMPTY);
        notify(t('calendar.google.linkedNow', { name }));
      },
    });
  };

  return (
    <section aria-labelledby="google-link" className="space-y-3">
      <h2 id="google-link" className="text-xl font-bold">
        {t('calendar.google.link')}
      </h2>
      <DisclosureList>
        <Disclosure title={t('calendar.google.help.title')}>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>
              <a
                href="https://calendar.google.com/calendar/r/settings"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-esn-cyan-text underline underline-offset-4"
              >
                {t('calendar.google.help.open')}
              </a>
            </li>
            <li>{t('calendar.google.help.choose')}</li>
            <li>{t('calendar.google.help.copy')}</li>
          </ol>
          <p className="mt-3 text-sm">{t('calendar.google.help.missing')}</p>
          <p className="mt-3 text-sm">{t('calendar.google.help.private')}</p>
        </Disclosure>
      </DisclosureList>
      <Card className="p-5">
        <form className="space-y-5" onSubmit={submit}>
          <Field
            id="google-address"
            label={t('calendar.google.address')}
            hint={t('calendar.google.addressHint')}
          >
            <Input
              id="google-address"
              type="url"
              autoComplete="off"
              placeholder="https://calendar.google.com/calendar/ical/..."
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              required
              maxLength={1000}
            />
          </Field>
          <Field
            id="google-name"
            label={t('calendar.google.name')}
            hint={t('calendar.google.nameHint')}
          >
            <Input
              id="google-name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
              maxLength={80}
            />
          </Field>
          <Field
            id="google-type"
            label={t('calendar.google.label')}
            hint={t('calendar.google.labelHint')}
          >
            <TypeSelect
              id="google-type"
              value={form.type}
              onChange={(type) => setForm({ ...form, type })}
            />
          </Field>
          {link.error && <Alert variant="error">{errorMessage(link.error)}</Alert>}
          <Button type="submit" disabled={link.isPending}>
            {t(link.isPending ? 'calendar.google.linking' : 'calendar.google.linkButton')}
          </Button>
        </form>
      </Card>
    </section>
  );
}
