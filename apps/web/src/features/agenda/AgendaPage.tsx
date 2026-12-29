import { type AgendaDto, AgendaStage } from '@ga-app/shared';
import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { LiveDot } from '@/components/ui/rows';
import { PendingVotesBanner } from '@/features/voting';
import { apiUrl } from '@/lib/basePath';
import { formatPeriod } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { AgendaItemDialog } from './AgendaItemDialog';
import { AgendaItems } from './AgendaItems';
import { Amendments } from './Amendments';
import { programmePosition } from './domain/position';
import { ItemClock } from './ItemClock';
import { DelayBadge } from './ItemTime';
import { LiveStreamDialog } from './LiveStreamDialog';
import { PublicationDeadline, PublicationStrip, PublishDialog } from './Publication';
import { useAgenda, useChangeAgenda } from './queries';
import { ServerTime } from './serverTime';
import { agendaDays, agendaDelay } from './times';

/** The programme of an event. What happens at this moment is on the Now page. */
export function AgendaPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const agenda = useAgenda(params.get('event') ?? '');

  return (
    <div className="space-y-4 sm:space-y-5">
      {!agenda.data?.event && <PageHeader title={t('agenda.title')} />}
      {!agenda.data && <NotLoaded error={agenda.error} className="h-64" />}
      {agenda.data && !agenda.data.event && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {agenda.data?.event && (
        // Another event starts over, with its own day.
        <ServerTime
          key={agenda.data.event.id}
          value={{ now: agenda.data.now, receivedAt: agenda.dataUpdatedAt }}
        >
          <Agenda agenda={agenda.data} eventId={agenda.data.event.id} />
        </ServerTime>
      )}
    </div>
  );
}

function Agenda({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const current = agenda.items.find((item) => item.id === agenda.currentItemId);
  const { config } = usePublicConfig();
  const [params] = useSearchParams();
  const linkedId = params.get('item');
  const selected = linkedId === null ? null : agenda.items.find((item) => item.id === linkedId);
  const [chosenItemId, setChosenItemId] = useState<string | null>(null);
  // An open item decides the day.
  const shownItemId = selected?.id ?? chosenItemId;
  const isGone = linkedId !== null && !selected;
  const showsNow = current !== undefined || agenda.canManage;

  if (!agenda.canManage && !agenda.isPublished) {
    return <Alert variant="info">{t('agenda.notPublished')}</Alert>;
  }
  return (
    <>
      <PageHeader
        title={t('agenda.title')}
        badges={
          agenda.canManage &&
          agenda.isPublished &&
          !agenda.publication && <Badge variant="success">{t('agenda.publishedStatus')}</Badge>
        }
        intro={<EventSwitcher event={agenda.event} />}
        actions={
          agenda.canManage && (
            <ManageActions agenda={agenda} eventId={eventId} shownItemId={shownItemId} />
          )
        }
      />
      {isGone && <Alert variant="warning">{t('agenda.itemGone')}</Alert>}
      {agenda.canManage && <ManageNotices agenda={agenda} eventId={eventId} />}
      {!config.hideVoting && <PendingVotesBanner />}
      <PublicationStrip agenda={agenda} eventId={eventId} />
      {showsNow && <NowStrip agenda={agenda} eventId={eventId} />}
      <section aria-label={t('agenda.programme')} className="min-w-0 space-y-3">
        {agenda.items.length === 0 ? (
          <EmptyState>{t('agenda.empty')}</EmptyState>
        ) : (
          <AgendaItems
            agenda={agenda}
            eventId={eventId}
            selected={selected ?? null}
            chosenItemId={shownItemId}
            onChooseItem={setChosenItemId}
          />
        )}
        {agenda.wasChanged && !agenda.publication && (
          <Link
            to={`/agenda/changes?event=${eventId}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('agenda.changes.open')}
          </Link>
        )}
      </section>
      {agenda.publication && <Amendments agenda={agenda} eventId={eventId} />}
    </>
  );
}

/** What goes on, how long already, and how late the assembly is. */
function NowStrip({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { current } = programmePosition(agenda);
  const delay = agendaDelay(agenda);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 py-2">
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-semibold wrap-anywhere">
          {current && <LiveDot />}
          {current ? t('agenda.nowStrip', { title: current.title }) : t('agenda.nothingNow')}
        </p>
        {current?.startedAt && (
          <p className="text-sm text-muted-foreground tabular-nums">
            {t('agenda.times.startedAt', {
              time: formatPeriod(current.startedAt, null, config.timezone),
            })}
          </p>
        )}
      </div>
      {current && <ItemClock item={current} />}
      {delay !== null && <DelayBadge minutes={delay} />}
      <Link to={`/now?event=${eventId}`} className={buttonVariants({ variant: 'outline' })}>
        {t('agenda.openNow')}
        <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
      </Link>
    </div>
  );
}

/** What the team should know about who sees this agenda. */
function ManageNotices({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const { event: currentEvent } = useCurrentEvent();
  return (
    <div className="space-y-3 empty:hidden">
      {!agenda.isPublished && <Alert variant="warning">{t('agenda.draftNotice')}</Alert>}
      <PublicationDeadline agenda={agenda} />
      {agenda.isPublished && currentEvent && currentEvent.id !== eventId && (
        <Alert variant="info">{t('agenda.otherEventFirst', { name: currentEvent.name })}</Alert>
      )}
    </div>
  );
}

function ManageActions({
  agenda,
  eventId,
  shownItemId,
}: {
  agenda: AgendaDto;
  eventId: string;
  shownItemId: string | null;
}) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const [adding, setAdding] = useState(false);
  const [editingStream, setEditingStream] = useState(false);
  const [publishing, setPublishing] = useState<AgendaStage | null>(null);
  const setPublished = (isPublished: boolean) =>
    change.mutate({ action: 'settings', input: { isPublished } });
  const next = agenda.nextPublication?.stage;
  const last = agenda.publication?.stage;

  return (
    <>
      <ActionBar
        align="end"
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
          last === AgendaStage.PROVISIONAL && {
            label: t('agenda.publications.publishAgain.PROVISIONAL'),
            onSelect: () => setPublishing('PROVISIONAL'),
          },
          next !== AgendaStage.FINAL && {
            label: t(
              `agenda.publications.${last === AgendaStage.FINAL ? 'publishAgain' : 'publish'}.FINAL`,
            ),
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
        <Button variant={next ? 'outline' : 'default'} onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('agenda.newItem')}
        </Button>
      </ActionBar>
      {adding && (
        <AgendaItemDialog
          eventId={eventId}
          item={null}
          // Without a time of its own, it becomes the last one of the day on the screen.
          afterItemId={agendaDays(agenda, config.timezone, shownItemId).rows.at(-1)?.item.id}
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
    </>
  );
}
