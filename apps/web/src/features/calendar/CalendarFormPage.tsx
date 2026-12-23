import {
  CATEGORY_COLORS,
  type CalendarEntryDto,
  CalendarEntryTypeSchema,
  type CalendarLinkDto,
  CalendarLinkTypeSchema,
  dayIn,
} from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { EventField, NotifyField } from '@/components/publish/fields';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useCalendarEntry, useSaveCalendarEntry } from './api';
import { daysOf } from './days';
import { LinksField } from './LinksField';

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
  const errorMessage = useErrorMessage();
  const { data, error } = useCalendarEntry(id);
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  return <EntryForm key={data.id} entry={data} links={data.links} />;
}

const atMidnight = (day: string) => `${day}T00:00:00.000Z`;
const atNoon = (day: string) => new Date(`${day}T12:00`).toISOString();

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
  const { markChanged } = useUnsavedGuard();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const save = useSaveCalendarEntry(entry?.id);
  const [form, setForm] = useState(() => {
    const days = entry && daysOf(entry, config.timezone);
    const firstDay = days?.first ?? day ?? dayIn(config.timezone, new Date());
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
  });
  const change = (patch: Partial<typeof form>) => setForm((old) => ({ ...old, ...patch }));

  if (!can('calendar.manage')) return <Alert variant="error">{t('errors.FORBIDDEN')}</Alert>;

  const { firstDay, lastDay, isAllDay, ...fields } = form;
  const startsAt = isAllDay ? firstDay && atMidnight(firstDay) : form.startsAt;
  const endsAt = isAllDay ? (lastDay ? atMidnight(lastDay) : null) : form.endsAt;
  const endsTooEarly = Boolean(startsAt && endsAt && endsAt < startsAt);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!startsAt || endsTooEarly) return;
    save.mutate(
      {
        ...fields,
        isAllDay,
        startsAt,
        endsAt,
        links: form.links.map(({ type, id }) => ({ type, id })),
      },
      { onSuccess: ({ id }) => navigate(`/calendar/${id}`) },
    );
  };

  return (
    <form onInput={markChanged} className="mx-auto max-w-3xl space-y-6" onSubmit={submit}>
      <h1 className="text-2xl font-bold tracking-tight">
        {t(entry ? 'calendar.edit' : 'calendar.add')}
      </h1>
      <Card className="space-y-5 p-5">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="entry-type" label={t('calendar.type')}>
            <Select
              id="entry-type"
              value={form.type}
              onChange={(event) =>
                change({ type: CalendarEntryTypeSchema.catch('EVENT').parse(event.target.value) })
              }
            >
              {CalendarEntryTypeSchema.options.map((type) => (
                <option key={type} value={type}>
                  {t(`calendar.types.${type}`)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field id="entry-name" label={t('dashboard.name')}>
              <Input
                id="entry-name"
                value={form.name}
                onChange={(event) => change({ name: event.target.value })}
                required
                maxLength={200}
              />
            </Field>
          </div>
        </div>
        <div className="flex min-h-11 items-center gap-3">
          <Switch
            id="entry-all-day"
            checked={isAllDay}
            onCheckedChange={(checked) => change({ isAllDay: checked })}
            aria-label={t('calendar.allDay')}
          />
          <Label htmlFor="entry-all-day">{t('calendar.allDay')}</Label>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {isAllDay ? (
            <>
              <Field id="entry-first-day" label={t('calendar.firstDay')}>
                <Input
                  id="entry-first-day"
                  type="date"
                  value={firstDay}
                  onChange={(event) => change({ firstDay: event.target.value })}
                  required
                />
              </Field>
              <Field id="entry-last-day" label={t('calendar.lastDay')} hint={t('calendar.endHint')}>
                <Input
                  id="entry-last-day"
                  type="date"
                  min={firstDay}
                  value={lastDay}
                  onChange={(event) => change({ lastDay: event.target.value })}
                />
              </Field>
            </>
          ) : (
            <>
              <DateTimeField
                id="entry-starts-at"
                label={t(form.type === 'EVENT' ? 'calendar.startsAt' : 'calendar.at')}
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
        {endsTooEarly && <Alert variant="error">{t('calendar.endsTooEarly')}</Alert>}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="entry-location" label={t('calendar.location')}>
            <Input
              id="entry-location"
              value={form.location}
              onChange={(event) => change({ location: event.target.value })}
              maxLength={200}
            />
          </Field>
          <Field id="entry-target" label={t('calendar.target')}>
            <Input
              id="entry-target"
              value={form.target}
              onChange={(event) => change({ target: event.target.value })}
              maxLength={200}
            />
          </Field>
          <Field id="entry-action" label={t('calendar.action')} hint={t('calendar.actionHint')}>
            <Input
              id="entry-action"
              value={form.action}
              onChange={(event) => change({ action: event.target.value })}
              maxLength={200}
            />
          </Field>
          <Field id="entry-color" label={t('calendar.color')}>
            <Select
              id="entry-color"
              value={form.actionColor}
              onChange={(event) => {
                const actionColor = CATEGORY_COLORS.find((item) => item === event.target.value);
                if (actionColor) change({ actionColor });
              }}
            >
              {CATEGORY_COLORS.map((color) => (
                <option key={color} value={color}>
                  {t(`dashboard.colors.${color}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <RichTextEditor
          label={t('calendar.description')}
          value={form.description}
          onChange={(description) => change({ description })}
        />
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
      </Card>
      {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Link
          to={entry ? `/calendar/${entry.id}` : '/calendar'}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('common.cancel')}
        </Link>
        <Button type="submit" disabled={save.isPending}>
          {t(entry ? 'common.save' : 'common.create')}
        </Button>
      </div>
    </form>
  );
}
