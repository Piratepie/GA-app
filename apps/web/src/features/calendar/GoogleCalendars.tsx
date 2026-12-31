import {
  type CalendarEntryType,
  CalendarEntryTypeSchema,
  type GoogleCalendarDto,
  type LinkGoogleCalendarInput,
} from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { type ComponentProps, type FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Field } from '@/components/ui/field';
import { TextField } from '@/components/ui/fields';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { HELP_SUMMARY } from './items';
import {
  useGoogleCalendars,
  useLabelGoogleCalendar,
  useLinkGoogleCalendar,
  useRefreshGoogleCalendar,
  useUnlinkGoogleCalendar,
} from './queries';

/** For the team: the Google Calendars whose events everybody sees in the app. */
export function GoogleCalendars({ onUnlink }: { onUnlink: (calendar: GoogleCalendarDto) => void }) {
  const { t } = useTranslation();
  const { data, error } = useGoogleCalendars();
  const [isLinking, setIsLinking] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const closeForm = () => {
    setIsLinking(false);
    requestAnimationFrame(() => addButton.current?.focus());
  };

  if (!data) return <NotLoaded error={error} className="h-24" />;
  const showLinkForm = data.calendars.length === 0 || isLinking;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('calendar.google.intro')}</p>
      {data.calendars.length > 0 && (
        <ul>
          {data.calendars.map((calendar) => (
            <CalendarRow
              key={calendar.id}
              calendar={calendar}
              onUnlink={() => onUnlink(calendar)}
            />
          ))}
        </ul>
      )}
      {showLinkForm ? (
        <LinkForm onCancel={isLinking ? closeForm : undefined} onLinked={closeForm} />
      ) : (
        <Button ref={addButton} variant="outline" onClick={() => setIsLinking(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {t('calendar.google.linkAnother')}
        </Button>
      )}
    </div>
  );
}

export function UnlinkDialog({
  calendar: { id, name },
  onClose,
}: {
  calendar: GoogleCalendarDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const unlink = useUnlinkGoogleCalendar();
  return (
    <ConfirmDialog
      open
      title={t('calendar.google.unlinkTitle', { name })}
      description={t('calendar.google.unlinkText')}
      confirmLabel={t('calendar.google.unlink')}
      destructive
      onClose={onClose}
      onConfirm={() => unlink.mutateAsync(id)}
    />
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
  const notifyError = useNotifyError();
  const refresh = useRefreshGoogleCalendar();
  const label = useLabelGoogleCalendar();
  const shownType = label.isPending ? label.variables.type : type;
  return (
    <li className="space-y-3 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="font-semibold wrap-anywhere">{name}</h3>
          <p className="text-sm text-muted-foreground">
            {t('calendar.google.refreshedAt', {
              date: formatDateTime(refreshedAt, config.timezone),
            })}
          </p>
        </div>
        <Field id={`label-${id}`} label={t('calendar.google.label')}>
          <TypeSelect
            id={`label-${id}`}
            className="sm:w-44"
            value={shownType}
            // Not disabled while it saves, or somebody with a keyboard loses their place
            onChange={(chosen) =>
              label.mutate(
                { id, type: chosen },
                {
                  onSuccess: () => notify(t('calendar.google.labelled', { name })),
                  onError: notifyError,
                },
              )
            }
          />
        </Field>
        <ActionBar
          isInRow
          label={name}
          more={[
            {
              label: t('calendar.google.refresh'),
              disabled: refresh.isPending,
              onSelect: () =>
                refresh.mutate(id, {
                  // What is wrong shows in the row
                  onSuccess: (result) =>
                    !result.problem && notify(t('calendar.google.refreshed', { name })),
                  onError: notifyError,
                }),
            },
            { label: t('calendar.google.unlink'), onSelect: onUnlink, isDestructive: true },
          ]}
        />
      </div>
      {problem && <Alert variant="warning">{t(`calendar.google.problems.${problem}`)}</Alert>}
    </li>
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

function LinkForm({ onCancel, onLinked }: { onCancel?: () => void; onLinked: () => void }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const link = useLinkGoogleCalendar();
  const [form, setForm] = useState(EMPTY);
  const address = useRef<HTMLInputElement>(null);
  const focusesFirst = Boolean(onCancel);
  useEffect(() => {
    if (focusesFirst) address.current?.focus();
  }, [focusesFirst]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const { name } = await link.mutateAsync(form);
      onLinked();
      notify(t('calendar.google.linkedNow', { name }));
    } catch {
      // The form shows the error above the buttons.
    }
  };

  return (
    <div className="space-y-4">
      <form
        aria-label={t('calendar.google.link')}
        className="space-y-4"
        onSubmit={(event) => void submit(event)}
      >
        <TextField
          id="google-address"
          label={t('calendar.google.address')}
          hint={t('calendar.google.addressHint')}
          ref={address}
          type="url"
          autoComplete="off"
          placeholder="https://calendar.google.com/calendar/ical/..."
          value={form.address}
          onChange={(value) => setForm({ ...form, address: value })}
          required
          maxLength={1000}
        />
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField
            id="google-name"
            label={t('calendar.google.name')}
            value={form.name}
            onChange={(value) => setForm({ ...form, name: value })}
            required
            maxLength={80}
          />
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
        </div>
        <ErrorAlert error={link.error} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={link.isPending}>
            {t(link.isPending ? 'calendar.google.linking' : 'calendar.google.linkButton')}
          </Button>
          {onCancel && (
            <Button variant="outline" disabled={link.isPending} onClick={onCancel}>
              {t('common.cancel')}
            </Button>
          )}
        </div>
      </form>
      <LinkHelp />
    </div>
  );
}

/** Under the form, because most people link one calendar once. */
function LinkHelp() {
  const { t } = useTranslation();
  return (
    <details className="text-sm">
      <summary className={HELP_SUMMARY}>{t('calendar.google.help.title')}</summary>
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
    </details>
  );
}
