import type { AgendaDto } from '@ga-app/shared';
import { Dices, FileText, MonitorPlay, Plus, Presentation } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { apiUrl } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useLinkedElement } from '@/lib/useLinkedElement';
import { AgendaItemDialog } from './AgendaItemDialog';
import { AgendaItems } from './AgendaItems';
import { useAgenda, useChangeAgenda } from './api';
import { FloorCard } from './FloorCard';
import { ItemLinks } from './ItemLinks';
import { LiveStream } from './LiveStream';
import { LiveStreamDialog } from './LiveStreamDialog';
import { MotionsCard } from './MotionsCard';

/** One screen for everybody in the plenary; the chair has more buttons on it. */
export function AgendaPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [params, setParams] = useSearchParams();
  const agenda = useAgenda(params.get('event') ?? '');

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-foreground">
        {agenda.data?.event
          ? t('agenda.titleOf', { event: agenda.data.event.name })
          : t('agenda.title')}
      </h1>
      {events.length > 1 && agenda.data?.event && (
        <div className="max-w-sm">
          <Field id="agenda-event" label={t('agenda.event')}>
            <Select
              id="agenda-event"
              value={agenda.data.event.id}
              onChange={(event) => setParams({ event: event.target.value }, { replace: true })}
            >
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      {agenda.isLoading && <Skeleton className="h-64 w-full" />}
      {!agenda.data && agenda.error && <Alert variant="error">{errorMessage(agenda.error)}</Alert>}
      {agenda.data && !agenda.data.event && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {agenda.data?.event && <Agenda agenda={agenda.data} eventId={agenda.data.event.id} />}
    </div>
  );
}

function Agenda({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const current = agenda.items.find((item) => item.id === agenda.currentItemId);
  const linkedId = useLinkedElement('item', true);
  const isGone = linkedId !== null && !agenda.items.some((item) => item.id === linkedId);

  if (!agenda.canManage && !agenda.isPublished) {
    return <Alert variant="info">{t('agenda.notPublished')}</Alert>;
  }
  return (
    <>
      {isGone && <Alert variant="warning">{t('agenda.itemGone')}</Alert>}
      {agenda.canManage && <ManageBar agenda={agenda} eventId={eventId} />}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {(current || agenda.streamUrl) && (
          <div className="min-w-0 space-y-4">
            {/* Stays in place between two items, so that the video does not start again */}
            <LiveStream url={agenda.streamUrl} />
            {current && (
              <>
                <Card className="space-y-2 border-2 border-primary p-5">
                  <p className="text-sm font-semibold text-muted-foreground">{t('agenda.now')}</p>
                  <h2 className="text-xl font-bold break-words">{current.title}</h2>
                  {current.description && (
                    <p className="break-words whitespace-pre-wrap">{current.description}</p>
                  )}
                  <ItemLinks item={current} />
                </Card>
                <MotionsCard agenda={agenda} eventId={eventId} />
                <FloorCard agenda={agenda} eventId={eventId} />
              </>
            )}
          </div>
        )}
        <section aria-labelledby="agenda-items" className="space-y-3">
          <h2 id="agenda-items" className="text-lg font-semibold">
            {t('agenda.items')}
          </h2>
          {agenda.items.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('agenda.empty')}</p>
          )}
          <AgendaItems agenda={agenda} eventId={eventId} linkedId={linkedId} />
        </section>
      </div>
    </>
  );
}

function ManageBar({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const [adding, setAdding] = useState(false);
  const [editingStream, setEditingStream] = useState(false);
  const currentIndex = agenda.items.findIndex((item) => item.id === agenda.currentItemId);
  const next = agenda.items.slice(currentIndex + 1).find((item) => !item.isDone);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Switch
          id="agenda-published"
          checked={agenda.isPublished}
          onCheckedChange={(isPublished) =>
            change.mutate({ action: 'settings', input: { isPublished } })
          }
        />
        <Label htmlFor="agenda-published">{t('agenda.published')}</Label>
      </div>
      <div className="flex flex-wrap gap-2">
        {next && (
          <Button
            className="whitespace-normal"
            disabled={change.isPending}
            onClick={() => change.mutate({ action: 'current', itemId: next.id })}
          >
            {t(currentIndex < 0 ? 'agenda.startWith' : 'agenda.nextItem', { title: next.title })}
          </Button>
        )}
        {currentIndex >= 0 && (
          <Button
            variant="outline"
            disabled={change.isPending}
            onClick={() => change.mutate({ action: 'current', itemId: null })}
          >
            {t('agenda.finishItem')}
          </Button>
        )}
        <Button variant="outline" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('agenda.newItem')}
        </Button>
        <Button variant="outline" onClick={() => setEditingStream(true)}>
          <MonitorPlay className="h-4 w-4" aria-hidden="true" />
          {t('stream.title')}
        </Button>
        <Link
          to={`/agenda/projector?event=${eventId}`}
          className={buttonVariants({ variant: 'outline' })}
        >
          <Presentation className="h-4 w-4" aria-hidden="true" />
          {t('agenda.projector')}
        </Link>
        {!config?.hideVoting && (
          <Link
            to={`/voting/starting-country?event=${eventId}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            <Dices className="h-4 w-4" aria-hidden="true" />
            {t('startingCountry.title')}
          </Link>
        )}
      </div>
      <section aria-labelledby="draft-minutes" className="space-y-2">
        <h2 id="draft-minutes" className="font-semibold">
          {t('agenda.minutes')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('agenda.minutesHint')}</p>
        <div className="flex flex-wrap gap-2">
          {(['md', 'docx'] as const).map((format) => (
            <a
              key={format}
              href={apiUrl(`/minutes/${eventId}?format=${format}`)}
              download
              className={buttonVariants({ variant: 'outline' })}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {t(`agenda.minutesAs.${format}`)}
            </a>
          ))}
        </div>
      </section>
      {adding && (
        <AgendaItemDialog eventId={eventId} item={null} onClose={() => setAdding(false)} />
      )}
      {editingStream && (
        <LiveStreamDialog
          eventId={eventId}
          streamUrl={agenda.streamUrl}
          onClose={() => setEditingStream(false)}
        />
      )}
    </div>
  );
}
