import { CATEGORY_COLORS, type DeadlineDto } from '@ga-app/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EventField, NotifyField } from '@/components/publish/fields';
import { Alert } from '@/components/ui/alert';
import { CategoryBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDeadlines, useDeleteDeadline, useSaveDeadline } from './api';
import { AddButton, SectionHeader, YearSelect } from './SectionHeader';

export function DeadlinesSection({ editing }: { editing: boolean }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [year, setYear] = useState('');
  const { data, error, isLoading } = useDeadlines(year);
  const remove = useDeleteDeadline();
  const [form, setForm] = useState<DeadlineDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<DeadlineDto | null>(null);

  return (
    <section aria-labelledby="deadlines" className="space-y-3">
      <SectionHeader id="deadlines" title={t('dashboard.deadlines.title')}>
        {data && (
          <YearSelect
            label={t('dashboard.deadlines.show')}
            currentLabel={t('dashboard.upcoming')}
            years={data.years}
            value={year}
            onChange={setYear}
          />
        )}
        {editing && (
          <AddButton label={t('dashboard.deadlines.new')} onClick={() => setForm('new')} />
        )}
      </SectionHeader>
      {isLoading && <Skeleton className="h-24 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data?.deadlines.length === 0 && (
        <p className="py-2 text-sm text-muted-foreground">{t('dashboard.deadlines.empty')}</p>
      )}
      <ul className="grid gap-3">
        {data?.deadlines.map((deadline) => (
          <li key={deadline.id}>
            <DeadlineCard deadline={deadline}>
              {editing && (
                <div className="flex gap-2 pt-1">
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label={t('dashboard.editItem', { name: deadline.name })}
                    onClick={() => setForm(deadline)}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label={t('dashboard.deleteItem', { name: deadline.name })}
                    onClick={() => setDeleting(deadline)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </DeadlineCard>
          </li>
        ))}
      </ul>
      {form && (
        <DeadlineDialog
          {...(form === 'new' ? {} : { deadline: form })}
          onClose={() => setForm(null)}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('dashboard.deleteTitle', { name: deleting?.name ?? '' })}
        description={t('dashboard.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setDeleting(null)}
        onConfirm={() => (deleting ? remove.mutateAsync(deleting.id) : Promise.resolve())}
      />
    </section>
  );
}

function DeadlineCard({ deadline, children }: { deadline: DeadlineDto; children: ReactNode }) {
  const { config } = usePublicConfig();
  const { name, at, target, action, actionColor, eventName } = deadline;
  return (
    <Card className="space-y-1.5 p-4">
      <h3 className="font-semibold break-words">{name}</h3>
      <p className="text-sm">
        <time dateTime={at}>{formatDateTime(at, config.timezone)}</time>
      </p>
      {(target || eventName) && (
        <p className="text-sm break-words text-muted-foreground">
          {[target, eventName].filter(Boolean).join(', ')}
        </p>
      )}
      {action && <CategoryBadge color={actionColor ?? 'light'} name={action} />}
      {children}
    </Card>
  );
}

function DeadlineDialog({ deadline, onClose }: { deadline?: DeadlineDto; onClose: () => void }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const save = useSaveDeadline(deadline?.id);
  const [form, setForm] = useState({
    name: deadline?.name ?? '',
    at: deadline?.at ?? null,
    target: deadline?.target ?? '',
    action: deadline?.action ?? '',
    actionColor: deadline?.actionColor ?? ('ESNcyan' as const),
    eventId: deadline?.eventId ?? null,
    notifyScheduledAt: deadline?.notifyScheduledAt ?? null,
  });
  const change = (patch: Partial<typeof form>) => setForm((old) => ({ ...old, ...patch }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.at) save.mutate({ ...form, at: form.at }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>
          {t(deadline ? 'dashboard.deadlines.edit' : 'dashboard.deadlines.new')}
        </DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <Field id="deadline-name" label={t('dashboard.name')}>
            <Input
              id="deadline-name"
              value={form.name}
              onChange={(event) => change({ name: event.target.value })}
              required
              maxLength={200}
            />
          </Field>
          <DateTimeField
            id="deadline-at"
            label={t('dashboard.deadlines.at')}
            value={form.at}
            onChange={(at) => change({ at })}
            required
          />
          <Field id="deadline-target" label={t('dashboard.deadlines.target')}>
            <Input
              id="deadline-target"
              value={form.target}
              onChange={(event) => change({ target: event.target.value })}
              maxLength={200}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="deadline-action" label={t('dashboard.deadlines.action')}>
              <Input
                id="deadline-action"
                value={form.action}
                onChange={(event) => change({ action: event.target.value })}
                maxLength={200}
              />
            </Field>
            <Field id="deadline-color" label={t('dashboard.deadlines.color')}>
              <Select
                id="deadline-color"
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
          <EventField
            id="deadline-event"
            value={form.eventId}
            current={deadline}
            onChange={(eventId) => change({ eventId })}
          />
          <NotifyField
            id="deadline-notify"
            value={form.notifyScheduledAt}
            notifiedAt={deadline?.notifiedAt ?? null}
            onChange={(notifyScheduledAt) => change({ notifyScheduledAt })}
          />
          {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t(deadline ? 'common.save' : 'common.create')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
