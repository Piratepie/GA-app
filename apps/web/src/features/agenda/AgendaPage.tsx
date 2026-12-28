import type { AgendaDto, AgendaStage } from '@ga-app/shared';
import { ListOrdered, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { PendingVotesBanner } from '@/features/voting';
import { apiUrl } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useLinkedElement } from '@/lib/useLinkedElement';
import { AgendaItemDialog } from './AgendaItemDialog';
import { AgendaItems } from './AgendaItems';
import { Amendments } from './Amendments';
import { useAgenda, useChangeAgenda } from './api';
import { LiveStreamDialog } from './LiveStreamDialog';
import { PublicationDeadline, PublicationStrip, PublishDialog } from './Publication';
import { agendaDays } from './times';

/** The programme of an event. What happens at this moment is on the Now page. */
export function AgendaPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [params, setParams] = useSearchParams();
  const agenda = useAgenda(params.get('event') ?? '');

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title={t('agenda.title')}
        actions={
          events.length > 1 &&
          agenda.data?.event && (
            <Select
              aria-label={t('agenda.event')}
              className="w-auto max-w-full"
              value={agenda.data.event.id}
              onChange={(event) => setParams({ event: event.target.value }, { replace: true })}
            >
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </Select>
          )
        }
      />
      {agenda.isLoading && <Skeleton className="h-64 w-full" />}
      {!agenda.data && agenda.error && <Alert variant="error">{errorMessage(agenda.error)}</Alert>}
      {agenda.data && !agenda.data.event && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {agenda.data?.event && (
        // Another event or a link to another item starts over, with its own day.
        <Agenda
          key={`${agenda.data.event.id} ${params.get('item')}`}
          agenda={agenda.data}
          eventId={agenda.data.event.id}
        />
      )}
    </div>
  );
}

function Agenda({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const index = agenda.items.findIndex((item) => item.id === agenda.currentItemId);
  const current = agenda.items[index];
  const { config } = usePublicConfig();
  const linkedId = useLinkedElement('item', true);
  const [chosenItemId, setChosenItemId] = useState(linkedId);
  const isGone = linkedId !== null && !agenda.items.some((item) => item.id === linkedId);

  if (!agenda.canManage && !agenda.isPublished) {
    return <Alert variant="info">{t('agenda.notPublished')}</Alert>;
  }
  return (
    <>
      {isGone && <Alert variant="warning">{t('agenda.itemGone')}</Alert>}
      {agenda.canManage && (
        <ManageBar agenda={agenda} eventId={eventId} chosenItemId={chosenItemId} />
      )}
      {!config.hideVoting && <PendingVotesBanner />}
      <PublicationStrip agenda={agenda} eventId={eventId} />
      {(current || agenda.canManage) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface p-4">
          <p className="min-w-0 font-semibold break-words">
            {current
              ? t('agenda.nowStrip', { title: `${index + 1}. ${current.title}` })
              : t('agenda.nothingNow')}
          </p>
          <Link to={`/now?event=${eventId}`} className={buttonVariants()}>
            {t('agenda.openNow')}
          </Link>
        </div>
      )}
      {agenda.items.length === 0 ? (
        <EmptyState icon={ListOrdered}>{t('agenda.empty')}</EmptyState>
      ) : (
        <AgendaItems
          agenda={agenda}
          eventId={eventId}
          linkedId={linkedId}
          chosenItemId={chosenItemId}
          onChooseItem={setChosenItemId}
        />
      )}
      {agenda.publication && <Amendments agenda={agenda} eventId={eventId} />}
      {agenda.wasChanged && !agenda.publication && (
        <Link
          to={`/agenda/changes?event=${eventId}`}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('agenda.changes.open')}
        </Link>
      )}
    </>
  );
}

function ManageBar({
  agenda,
  eventId,
  chosenItemId,
}: {
  agenda: AgendaDto;
  eventId: string;
  chosenItemId: string | null;
}) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const { event: currentEvent } = useCurrentEvent();
  const [adding, setAdding] = useState(false);
  const [editingStream, setEditingStream] = useState(false);
  const [publishing, setPublishing] = useState<AgendaStage | null>(null);
  const setPublished = (isPublished: boolean) =>
    change.mutate({ action: 'settings', input: { isPublished } });
  const next = agenda.nextPublication?.stage;
  const last = agenda.publication?.stage;

  return (
    <div className="space-y-4">
      {!agenda.isPublished && <Alert variant="warning">{t('agenda.draftNotice')}</Alert>}
      <PublicationDeadline agenda={agenda} />
      {agenda.isPublished && currentEvent && currentEvent.id !== eventId && (
        <Alert variant="info">{t('agenda.otherEventFirst', { name: currentEvent.name })}</Alert>
      )}
      <ActionBar
        label={t('agenda.manage')}
        more={[
          { label: t('stream.title'), onSelect: () => setEditingStream(true) },
          !config.hideVoting && {
            label: t('startingCountry.title'),
            to: `/voting/starting-country?event=${eventId}`,
          },
          { label: t('common.showOnProjector'), to: `/agenda/projector?event=${eventId}` },
          ...(['md', 'docx'] as const).map((format) => ({
            label: t(`agenda.minutesMenu.${format}`),
            downloadHref: apiUrl(`/minutes/${eventId}?format=${format}`),
          })),
          agenda.nextPublication?.isProvisionalMissed === true && {
            label: t('agenda.publications.publish.PROVISIONAL'),
            onSelect: () => setPublishing('PROVISIONAL'),
          },
          last === 'PROVISIONAL' && {
            label: t('agenda.publications.publishAgain.PROVISIONAL'),
            onSelect: () => setPublishing('PROVISIONAL'),
          },
          next !== 'FINAL' && {
            label: t(`agenda.publications.${last === 'FINAL' ? 'publishAgain' : 'publish'}.FINAL`),
            onSelect: () => setPublishing('FINAL'),
          },
          !agenda.isPublished && {
            label: t('agenda.publications.show'),
            onSelect: () => setPublished(true),
          },
          agenda.isPublished && {
            label: t('agenda.unpublish'),
            onSelect: () => setPublished(false),
          },
        ]}
      >
        {next && (
          <Button disabled={agenda.items.length === 0} onClick={() => setPublishing(next)}>
            {t(`agenda.publications.publish.${next}`)}
          </Button>
        )}
        <Button variant="outline" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('agenda.newItem')}
        </Button>
      </ActionBar>
      {adding && (
        <AgendaItemDialog
          eventId={eventId}
          item={null}
          // Without a time of its own, it becomes the last one of the day on the screen.
          afterItemId={agendaDays(agenda, config.timezone, chosenItemId).rows.at(-1)?.item.id}
          onClose={() => setAdding(false)}
        />
      )}
      {publishing && (
        <PublishDialog
          agenda={agenda}
          eventId={eventId}
          stage={publishing}
          onClose={() => setPublishing(null)}
        />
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
