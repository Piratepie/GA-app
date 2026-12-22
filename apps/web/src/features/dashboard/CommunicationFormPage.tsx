import type { CommunicationDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Field } from '@/components/ui/field';
import { ImageField } from '@/components/ui/image-field';
import { Input } from '@/components/ui/input';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/AuthContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useCommunication, useSaveCommunication } from './api';
import { EventField, NotifyField } from './fields';

export function NewCommunicationPage() {
  return <CommunicationForm />;
}

export function EditCommunicationPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const { data, error } = useCommunication(id);
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  return <CommunicationForm key={data.id} communication={data} />;
}

function CommunicationForm({ communication }: { communication?: CommunicationDto }) {
  const { t } = useTranslation();
  const { markChanged } = useUnsavedGuard();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const { isDashboardManager } = useAuth();
  const save = useSaveCommunication(communication?.id);
  const [form, setForm] = useState(() => ({
    name: communication?.name ?? '',
    brief: communication?.brief ?? '',
    content: communication?.content ?? '',
    date: communication?.date ?? new Date().toISOString(),
    imageMediaId: communication?.imageMediaId ?? null,
    eventId: communication?.eventId ?? null,
    notifyScheduledAt: communication?.notifyScheduledAt ?? null,
  }));
  const change = (patch: Partial<typeof form>) => setForm((old) => ({ ...old, ...patch }));

  if (!isDashboardManager) return <Alert variant="error">{t('errors.FORBIDDEN')}</Alert>;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(form, { onSuccess: ({ id }) => navigate(`/communications/${id}`) });
  };

  return (
    <form onInput={markChanged} className="mx-auto max-w-3xl space-y-6" onSubmit={submit}>
      <h1 className="text-2xl font-bold tracking-tight">
        {t(communication ? 'dashboard.communications.edit' : 'dashboard.communications.new')}
      </h1>
      <Card className="space-y-5 p-5">
        <Field id="communication-name" label={t('dashboard.name')}>
          <Input
            id="communication-name"
            value={form.name}
            onChange={(event) => change({ name: event.target.value })}
            required
            maxLength={200}
          />
        </Field>
        <Field
          id="communication-brief"
          label={t('dashboard.communications.brief')}
          hint={t('dashboard.communications.briefHint')}
        >
          <Textarea
            id="communication-brief"
            value={form.brief}
            onChange={(event) => change({ brief: event.target.value })}
            maxLength={500}
          />
        </Field>
        <RichTextEditor
          label={t('dashboard.communications.content')}
          value={form.content}
          onChange={(content) => change({ content })}
        />
        <ImageField
          id="communication-image"
          label={t('dashboard.communications.image')}
          value={form.imageMediaId}
          onChange={(imageMediaId) => change({ imageMediaId })}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <DateTimeField
            id="communication-date"
            label={t('dashboard.communications.date')}
            value={form.date}
            onChange={(date) => date && change({ date })}
            required
          />
          <EventField
            id="communication-event"
            value={form.eventId}
            current={communication}
            onChange={(eventId) => change({ eventId })}
          />
        </div>
        <NotifyField
          id="communication-notify"
          value={form.notifyScheduledAt}
          notifiedAt={communication?.notifiedAt ?? null}
          onChange={(notifyScheduledAt) => change({ notifyScheduledAt })}
        />
      </Card>
      {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Link
          to={communication ? `/communications/${communication.id}` : '/dashboard'}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('common.cancel')}
        </Link>
        <Button type="submit" disabled={save.isPending}>
          {t(communication ? 'common.save' : 'common.create')}
        </Button>
      </div>
    </form>
  );
}
