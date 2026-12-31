import {
  type CalendarEntryDto,
  CalendarEntryType,
  CalendarEntryTypeSchema,
  type CalendarLinkDto,
  CalendarLinkTypeSchema,
  dayIn,
} from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { FormPage } from '@/components/layout/FormPage';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { EventField, NotifyField } from '@/components/publish/fields';
import { Alert } from '@/components/ui/alert';
import { DateTimeField } from '@/components/ui/date-time-field';
import { SelectField, SwitchField, TextField, toOptions } from '@/components/ui/fields';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useDraft } from '@/lib/useDraft';
import { daysOf } from './days';
import { LinksField } from './LinksField';
import { useCalendarEntry, useSaveCalendarEntry } from './queries';

/** The address can say on which day, or about what, the new entry is. */
export function NewCalendarEntryPage() {
  const [params] = useSearchParams();
  const linkType = CalendarLinkTypeSchema.safeParse(params.get('linkType')).data;
  const linkId = params.get('linkId');
  const day = params.get('day') ?? '';
  return (
    <EntryForm
      day={/^\d{4}-\d\d-\d\d$/.test(day) ? day : null}
      links={
        linkType && linkId ? [{ type: linkType, id: linkId, name: params.get('linkName') }] : []
      }
    />
  );
}

export function EditCalendarEntryPage() {
  const { id = '' } = useParams();
  const { data, error } = useCalendarEntry(id);
  if (!data) return <PageNotLoaded error={error} />;
  return <EntryForm key={data.id} entry={data} links={data.links} />;
}

const atMidnight = (day: string) => `${day}T00:00:00.000Z`;
const atNoon = (day: string) => new Date(`${day}T12:00`).toISOString();

function formOf(
  timeZone: string,
  links: CalendarLinkDto[],
  entry: CalendarEntryDto | undefined,
  day: string | null,
) {
  const days = entry && daysOf(entry, timeZone);
  const firstDay = days?.first ?? day ?? dayIn(timeZone, new Date());
  return {
    type: entry?.type ?? ('EVENT' as const),
    name: entry?.name ?? '',
    isAllDay: entry?.isAllDay ?? false,
    // Both are kept, so that switching to whole days and back loses nothing
    startsAt: entry && !entry.isAllDay ? entry.startsAt : atNoon(firstDay),
    endsAt: entry && !entry.isAllDay ? entry.endsAt : null,
    firstDay,
    lastDay: entry?.endsAt && days ? days.last : '',
    location: entry?.location ?? '',
    description: entry?.description ?? '',
    target: entry?.target ?? '',
    action: entry?.action ?? '',
    actionColor: entry?.actionColor ?? ('ESNcyan' as const),
    eventId: entry?.eventId ?? null,
    notifyScheduledAt: entry?.notifyScheduledAt ?? null,
    links,
  };
}
type EntryValues = ReturnType<typeof formOf>;

interface FieldsProps {
  form: EntryValues;
  change: (patch: Partial<EntryValues>) => void;
}

function EntryForm({
  entry,
  day = null,
  links,
}: {
  entry?: CalendarEntryDto;
  day?: string | null;
  links: CalendarLinkDto[];
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const saveEntry = useSaveCalendarEntry(entry?.id);
  const [form, change] = useDraft(() => formOf(config.timezone, links, entry, day));

  if (!can('calendar.manage')) return <Alert variant="error">{t('errors.FORBIDDEN')}</Alert>;

  const { firstDay, lastDay, isAllDay, ...fields } = form;
  const startsAt = isAllDay ? firstDay && atMidnight(firstDay) : form.startsAt;
  const endsAt = isAllDay ? (lastDay ? atMidnight(lastDay) : null) : form.endsAt;
  const endsTooEarly = Boolean(startsAt && endsAt && endsAt < startsAt);

  const save = async () => {
    await saveEntry.mutateAsync({
      ...fields,
      isAllDay,
      startsAt,
      endsAt,
      links: form.links.map(({ type, id }) => ({ type, id })),
    });
    // Back to the month, where it now stands.
    return `/calendar?day=${isAllDay ? firstDay : dayIn(config.timezone, new Date(startsAt))}`;
  };

  return (
    <FormPage
      title={t(entry ? 'calendar.edit' : 'calendar.add')}
      back={
        entry
          ? { to: `/calendar/${entry.id}`, label: entry.name }
          : { to: '/calendar', label: t('calendar.back') }
      }
      problem={endsTooEarly && { text: t('calendar.endsTooEarly'), section: 'entry' }}
      submitLabel={t(entry ? 'common.save' : 'common.create')}
      onSave={save}
      sections={[
        {
          id: 'entry',
          label: t('calendar.entryTab'),
          content: (
            <>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:gap-4">
                <TextField
                  id="entry-name"
                  label={t('dashboard.name')}
                  value={form.name}
                  onChange={(value) => change({ name: value })}
                  required
                  maxLength={200}
                />
                <SelectField
                  id="entry-type"
                  label={t('calendar.type')}
                  value={form.type}
                  options={toOptions(CalendarEntryTypeSchema.options, (type) =>
                    t(`calendar.types.${type}`),
                  )}
                  onChange={(type) => change({ type })}
                />
              </div>
              <EntryTimes form={form} change={change} />
              <TextField
                id="entry-location"
                label={t('calendar.location')}
                value={form.location}
                onChange={(value) => change({ location: value })}
                maxLength={200}
              />
              <RichTextEditor
                label={t('calendar.description')}
                value={form.description}
                onChange={(description) => change({ description })}
              />
            </>
          ),
        },
        {
          id: 'more',
          label: t('calendar.moreTab'),
          content: <MoreFields form={form} change={change} entry={entry} />,
        },
      ]}
    />
  );
}

/** Whole days, or a moment with a time. */
function EntryTimes({ form, change }: FieldsProps) {
  const { t } = useTranslation();
  const { firstDay, lastDay, isAllDay } = form;
  return (
    <fieldset aria-label={t('calendar.at')} className="min-w-0 space-y-2 sm:space-y-3">
      <SwitchField
        id="entry-all-day"
        label={t('calendar.allDay')}
        checked={isAllDay}
        onCheckedChange={(checked) => change({ isAllDay: checked })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {isAllDay ? (
          <>
            <TextField
              id="entry-first-day"
              label={t('calendar.firstDay')}
              type="date"
              value={firstDay}
              onChange={(value) => change({ firstDay: value })}
              required
            />
            <TextField
              id="entry-last-day"
              label={t('calendar.lastDay')}
              hint={t('calendar.endHint')}
              type="date"
              min={firstDay}
              value={lastDay}
              onChange={(value) => change({ lastDay: value })}
            />
          </>
        ) : (
          <>
            <DateTimeField
              id="entry-starts-at"
              label={t(form.type === CalendarEntryType.EVENT ? 'calendar.startsAt' : 'calendar.at')}
              value={form.startsAt}
              onChange={(value) => change({ startsAt: value ?? '' })}
              required
            />
            <DateTimeField
              id="entry-ends-at"
              label={t('calendar.endsAt')}
              hint={t('calendar.endHint')}
              value={form.endsAt}
              onChange={(value) => change({ endsAt: value })}
            />
          </>
        )}
      </div>
    </fieldset>
  );
}

function MoreFields({
  form,
  change,
  entry,
}: FieldsProps & { entry: CalendarEntryDto | undefined }) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        id="entry-target"
        label={t('calendar.target')}
        value={form.target}
        onChange={(value) => change({ target: value })}
        maxLength={200}
      />
      {/* A label is not asked for any more, but one that is there can be changed. */}
      {entry?.action && (
        <TextField
          id="entry-action"
          label={t('calendar.action')}
          hint={t('calendar.actionHint')}
          value={form.action}
          onChange={(value) => change({ action: value })}
          maxLength={200}
        />
      )}
      <EventField
        id="entry-event"
        value={form.eventId}
        current={entry}
        onChange={(eventId) => change({ eventId })}
      />
      <LinksField
        value={form.links}
        eventId={form.eventId}
        onChange={(value) => change({ links: value })}
      />
      <NotifyField
        id="entry-notify"
        value={form.notifyScheduledAt}
        notifiedAt={entry?.notifiedAt ?? null}
        onChange={(notifyScheduledAt) => change({ notifyScheduledAt })}
      />
    </>
  );
}
