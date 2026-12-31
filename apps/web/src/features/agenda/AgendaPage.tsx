import type { AgendaDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { TabSet } from '@/components/ui/tabs';
import { AgendaActions } from './AgendaActions';
import { AgendaItems } from './AgendaItems';
import { AgendaState, AgendaStateBadge } from './AgendaState';
import { changedItems } from './changedItems';
import { isAgendaShown, whyNoAgenda } from './domain/visibility';
import { ImportDialog } from './ImportDialog';
import { AskProcedural, ProceduralQuestions } from './ProceduralQuestions';
import { useAgenda, useAgendaChanges, useAmendments, useChangeAgenda } from './queries';
import { ServerTime } from './serverTime';

/** The programme of an event, if it has one. What happens at this moment is on the Now page. */
export function AgendaPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const { data: agenda, error, dataUpdatedAt } = useAgenda(params.get('event') ?? '');

  if (!agenda?.event) {
    return (
      <Page>
        <PageHeader title={t('agenda.title')} />
        {agenda ? (
          <Alert variant="info">{t('agenda.noEvent')}</Alert>
        ) : (
          <NotLoaded error={error} className="h-64" />
        )}
      </Page>
    );
  }
  const { id } = agenda.event;
  return (
    // Another event starts over, with its own day.
    <ServerTime key={id} value={{ now: agenda.now, receivedAt: dataUpdatedAt }}>
      <Page>
        {isAgendaShown(agenda) ? (
          <Agenda agenda={agenda} eventId={id} />
        ) : (
          <NoAgenda agenda={agenda} eventId={id} />
        )}
      </Page>
    </ServerTime>
  );
}

/** Not every event has an agenda, and one that the team still prepares is not for everybody. */
function NoAgenda({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const [isImporting, setIsImporting] = useState(false);
  return (
    <>
      <PageHeader title={t('agenda.title')} />
      <EventSwitcher event={agenda.event} />
      <EmptyState>{t(whyNoAgenda(agenda))}</EmptyState>
      {agenda.canManage && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={change.isPending}
              onClick={() => change.mutate({ action: 'settings', input: { isPublished: false } })}
            >
              {t('agenda.create')}
            </Button>
            <Button variant="outline" onClick={() => setIsImporting(true)}>
              {t('agenda.import.title')}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">{t('agenda.createHint')}</p>
        </div>
      )}
      {isImporting && <ImportDialog eventId={eventId} onClose={() => setIsImporting(false)} />}
    </>
  );
}

function Agenda({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const [tab, openTab] = useAgendaTab();
  const linkedId = params.get('item');
  const selected = linkedId === null ? null : agenda.items.find((item) => item.id === linkedId);
  const [chosenItemId, setChosenItemId] = useState<string | null>(null);
  // A new agenda is there to be filled in.
  const [isEditing, setIsEditing] = useState(
    agenda.canManage && agenda.items.length === 0 && !agenda.isPublished,
  );
  // An open item decides the day.
  const shownItemId = selected?.id ?? chosenItemId;
  const isGone = linkedId !== null && !selected;

  const wasPublished = agenda.publication !== null;
  const { data: asked } = useAmendments(eventId, agenda.isPublished || agenda.canManage);
  // Only the team needs the number, so not every phone in the room asks for it.
  const { data: history } = useAgendaChanges(eventId, wasPublished && agenda.canManage);
  const last = history?.publications[0];
  const numOfChanges = last && history ? changedItems(last.items, history.now).length : 0;

  const numAsked = asked ? asked.amendments.length + asked.fromTopics.length : 0;
  const programme = (
    <AgendaItems
      agenda={agenda}
      eventId={eventId}
      selected={selected ?? null}
      chosenItemId={shownItemId}
      onChooseItem={setChosenItemId}
      isEditing={isEditing}
    />
  );

  return (
    <>
      <PageHeader
        title={t('agenda.title')}
        badges={<AgendaStateBadge agenda={agenda} />}
        intro={
          isEditing ? (
            t(agenda.isPublished ? 'agenda.edit.savedLive' : 'agenda.edit.saved')
          ) : (
            <AgendaState
              agenda={agenda}
              eventId={eventId}
              numOfChanges={numOfChanges}
              historyLink={`/agenda/history?event=${eventId}`}
            />
          )
        }
        actions={
          <>
            {asked && !agenda.canManage && (
              <AskProcedural
                agenda={agenda}
                eventId={eventId}
                list={asked}
                onAsked={() => openTab('questions')}
              />
            )}
            <AgendaActions
              agenda={agenda}
              eventId={eventId}
              shownItemId={shownItemId}
              hasChanges={numOfChanges > 0}
              isEditing={isEditing}
              onEdit={setIsEditing}
            />
          </>
        }
      />
      {isGone && <Alert variant="warning">{t('agenda.itemGone')}</Alert>}
      {asked && (numAsked > 0 || tab === 'questions') && !isEditing ? (
        <TabSet
          tabs={[
            { id: 'programme', label: t('agenda.programme'), content: programme },
            {
              id: 'questions',
              label: t('agenda.amendments.title'),
              count: numAsked,
              content: (
                <ProceduralQuestions
                  agenda={agenda}
                  eventId={eventId}
                  list={asked}
                  onAsked={() => openTab('questions')}
                />
              ),
            },
          ]}
          value={tab === 'questions' ? tab : 'programme'}
          onValueChange={openTab}
        />
      ) : (
        programme
      )}
    </>
  );
}

/** The open tab is in the address. A link to one amendment opens that tab as well. */
function useAgendaTab(): [tab: string, open: (tab: string) => void] {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? (params.has('amendment') ? 'questions' : 'programme');
  const open = (id: string) => {
    const next = new URLSearchParams(params);
    next.delete('amendment');
    next.delete('item');
    if (id === 'programme') next.delete('tab');
    else next.set('tab', id);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  return [tab, open];
}
