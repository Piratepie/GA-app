import type { AgendaDto, AgendaItemDto } from '@ga-app/shared';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Disclosure, DisclosureList } from '@/components/ui/disclosure';
import { Skeleton } from '@/components/ui/skeleton';
import { CurrentVote, statusKey, useCurrentVotes } from '@/features/voting';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { AgendaItemDialog } from './AgendaItemDialog';
import { useAgenda, useChangeAgenda } from './api';
import { ChairControls, useLimitText } from './ChairControls';
import { AskForFloor, Floor, WaitingList } from './Floor';
import { ItemDetails } from './ItemContext';
import { LiveStream } from './LiveStream';
import { OpenMotion, OtherWaysRow, WaitingMotion } from './Motions';
import { RequestFloorDialog } from './RequestFloorDialog';
import { SettleQuestionDialog, type Settling } from './SettleQuestionDialog';
import { currentAndNext } from './times';

type Change = ReturnType<typeof useChangeAgenda>;

/** The one page to keep open during the plenary, also for the chair. It follows by itself. */
export function NowPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const { data: agenda, error } = useAgenda(params.get('event') ?? '');

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {agenda?.event && (agenda.canManage || agenda.isPublished) ? (
        <Plenary agenda={agenda} eventId={agenda.event.id} />
      ) : (
        <>
          <PageHeader title={t('now.title')} />
          {!agenda && !error && <Skeleton className="h-64 w-full" />}
          {!agenda && error && <Alert variant="error">{errorMessage(error)}</Alert>}
          {agenda && (
            <Alert variant="info">
              {t(agenda.event ? 'agenda.notPublished' : 'agenda.noEvent')}
            </Alert>
          )}
        </>
      )}
    </div>
  );
}

/**
 * One thing gets the frame: a vote, else a procedural proposal, else who speaks. The rest is in the
 * rows below it. A new part for the plenary is a new row.
 */
function Plenary({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const limitText = useLimitText();
  const { config } = usePublicConfig();
  const [isAsking, setIsAsking] = useState(false);
  const [settling, setSettling] = useState<Settling | null>(null);
  const { canManage, waiting, motions } = agenda;
  const current = agenda.items.find((item) => item.id === agenda.currentItemId);
  const votes = useCurrentVotes(eventId, current?.votingSession?.id ?? null, !config.hideVoting);
  // It stays after it closed, so that people see the result there.
  const shownVotes = votes.filter((vote) => vote.status !== 'READY');
  const comingVotes = votes.filter((vote) => vote.status === 'READY');
  const isFloorMain = shownVotes.length === 0 && !motions.open;
  const waitingText = [
    t('agenda.waiting', { count: waiting.length }),
    !agenda.isListOpen && `(${t('agenda.listClosed')})`,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <Header agenda={agenda} eventId={eventId} change={change} />
      {/* Always there, because a screen reader only announces what changes inside it. */}
      <div aria-live="polite" className="space-y-5">
        {current && !isFloorMain && agenda.speaking?.isOwn && (
          <Alert variant="success">{t('now.youSpeak')}</Alert>
        )}
        {current &&
          motions.waiting
            .filter((motion) => canManage || motion.isOwn)
            .map((motion) => (
              <WaitingMotion key={motion.id} motion={motion} agenda={agenda} change={change} />
            ))}
      </div>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        {shownVotes.map((vote) => (
          <CurrentVote key={vote.id} summary={vote} />
        ))}
      </Suspense>
      <div aria-live="polite">
        {current && motions.open && (
          <OpenMotion
            eventId={eventId}
            motion={motions.open}
            canManage={canManage}
            canPropose={agenda.canPropose}
            change={change}
          />
        )}
      </div>
      {current && isFloorMain && (
        <Card className="space-y-5 border-2 border-primary p-5">
          <Floor
            agenda={agenda}
            change={change}
            onAsk={() => setIsAsking(true)}
            onSettle={setSettling}
          />
          {canManage && (
            <div>
              <h2 className="font-sans text-sm font-semibold text-muted-foreground">
                {waitingText}
              </h2>
              <WaitingList agenda={agenda} change={change} onSettle={setSettling} />
            </div>
          )}
        </Card>
      )}
      <DisclosureList>
        {current && !(isFloorMain && canManage) && (
          <Disclosure title={t('agenda.speakersList')} fact={waitingText}>
            {!isFloorMain && (
              <Floor
                agenda={agenda}
                change={change}
                onAsk={() => setIsAsking(true)}
                onSettle={setSettling}
              />
            )}
            <WaitingList agenda={agenda} change={change} onSettle={setSettling} />
          </Disclosure>
        )}
        {current && canManage && (
          <Disclosure
            title={t('agenda.listSettings')}
            fact={t(agenda.isListOpen ? 'agenda.listSettingsOpen' : 'agenda.listSettingsClosed', {
              limit: limitText(agenda.speakingSeconds),
            })}
          >
            <div className="space-y-4">
              <ChairControls agenda={agenda} change={change} />
              <AskForFloor
                agenda={agenda}
                change={change}
                onAsk={() => setIsAsking(true)}
                onSettle={setSettling}
              />
            </div>
          </Disclosure>
        )}
        {current && <OtherWaysRow agenda={agenda} change={change} />}
        {comingVotes.map((vote) => (
          <Disclosure key={vote.id} title={vote.name} fact={t(statusKey(vote))}>
            <Suspense fallback={<Skeleton className="h-32 w-full" />}>
              <CurrentVote summary={vote} isRow />
            </Suspense>
          </Disclosure>
        ))}
        <LiveStream key="stream" url={agenda.streamUrl} />
      </DisclosureList>
      {/* Here, so that the text stays when a vote or a proposal takes the place of the floor. */}
      {isAsking && (
        <RequestFloorDialog
          itemId={agenda.currentItemId}
          change={change}
          onClose={() => setIsAsking(false)}
        />
      )}
      {settling && (
        <SettleQuestionDialog
          settling={settling}
          change={change}
          onClose={() => setSettling(null)}
        />
      )}
    </>
  );
}

function Header({
  agenda,
  eventId,
  change,
}: {
  agenda: AgendaDto;
  eventId: string;
  change: Change;
}) {
  const { t } = useTranslation();
  usePageTitle(t('now.title'));
  const { config } = usePublicConfig();
  const [editing, setEditing] = useState<AgendaItemDto | null>(null);
  const { index, current, currentTime, next, nextTime } = currentAndNext(agenda, config.timezone);
  return (
    <header className="space-y-2">
      <div aria-live="polite">
        <p className="text-sm font-semibold text-muted-foreground">
          {current
            ? t('now.itemOf', { number: index + 1, total: agenda.items.length })
            : t('now.title')}
        </p>
        <h1 className="text-2xl font-bold tracking-tight break-words">
          {current?.title ?? t('now.noItem')}
        </h1>
      </div>
      {currentTime && <p className="text-muted-foreground">{currentTime}</p>}
      {!current && next && (
        <p className={cn('break-words', nextTime ? 'font-semibold' : 'text-muted-foreground')}>
          {nextTime
            ? t('agenda.upNextAt', { title: next.title, time: nextTime })
            : t('agenda.upNext', { title: next.title })}
        </p>
      )}
      {current && <AboutItem key={current.id} item={current} />}
      {agenda.canManage && (
        <ActionBar
          label={t('agenda.manage')}
          more={[
            index >= 0 && {
              label: t('agenda.finishItem'),
              onSelect: () => change.mutate({ action: 'current', itemId: null }),
            },
            next !== undefined && {
              label: t('agenda.changeNextStart'),
              onSelect: () => setEditing(next),
            },
            { label: t('common.showOnProjector'), to: `/agenda/projector?event=${eventId}` },
            !config.hideVoting && {
              label: t('startingCountry.title'),
              to: `/voting/starting-country?event=${eventId}`,
            },
          ]}
        >
          {next && (
            <Button
              variant={current ? 'outline' : 'default'}
              className="whitespace-normal"
              disabled={change.isPending}
              onClick={() => change.mutate({ action: 'current', itemId: next.id })}
            >
              {t(current ? 'agenda.nextItem' : 'agenda.startWith', { title: next.title })}
            </Button>
          )}
        </ActionBar>
      )}
      {editing && (
        <AgendaItemDialog eventId={eventId} item={editing} onClose={() => setEditing(null)} />
      )}
    </header>
  );
}

function AboutItem({ item }: { item: AgendaDto['items'][number] }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  if (!item.description && !item.hasContext && !item.proposal && !item.topic) return null;
  return (
    <details onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-esn-cyan-text">
        {t('now.aboutItem')}
      </summary>
      {isOpen && <ItemDetails item={{ ...item, votingSession: null }} />}
    </details>
  );
}
