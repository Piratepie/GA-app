import { type AgendaDto, VotingSessionStatus } from '@ga-app/shared';
import { Vote } from 'lucide-react';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Alert } from '@/components/ui/alert';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { TopicPanel } from '@/features/topics';
import { CurrentVote, statusKey, useCurrentVotes, usePendingVotes } from '@/features/voting';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { AboutItem } from './AboutItem';
import { ChairControls } from './ChairControls';
import { itemMatter } from './domain/matter';
import { programmePosition } from './domain/position';
import { LiveStream } from './LiveStream';
import { MotionDialog } from './MotionDialog';
import { menuRow, OpenMotion, OtherMotions, WaitingMotion } from './Motions';
import { NowHeader } from './NowHeader';
import { ProgrammeSteps } from './Programme';
import { type AgendaMutation, useAgenda, useChangeAgenda } from './queries';
import { RequestFloorDialog } from './RequestFloorDialog';
import { SettleQuestionDialog, type Settling } from './SettleQuestionDialog';
import { SpeakersList, SpeakingNow } from './Speakers';
import { ServerTime } from './serverTime';

/** The one page to keep open during the plenary, also for the chair. It follows by itself. */
export function NowPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const { data: agenda, error, dataUpdatedAt } = useAgenda(params.get('event') ?? '');

  return (
    <div className="space-y-5 sm:space-y-6">
      {agenda?.event && (agenda.canManage || agenda.isPublished) ? (
        <ServerTime value={{ now: agenda.now, receivedAt: dataUpdatedAt }}>
          <Plenary agenda={agenda} eventId={agenda.event.id} />
        </ServerTime>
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

/** A result stays until the chair moves on, but a ballot the delegate owes comes first. */
function useVotesOfNow(eventId: string, linkedSessionId: string | null) {
  const { config } = usePublicConfig();
  const votes = useCurrentVotes(eventId, linkedSessionId, !config.hideVoting);
  const { data: pending } = usePendingVotes(!config.hideVoting);
  const shownVotes = votes.filter((vote) => vote.status !== VotingSessionStatus.READY);
  if (shownVotes.length > 1 && pending?.sessions.length) {
    const pendingIds = new Set(pending.sessions.map(({ sessionId }) => sessionId));
    shownVotes.sort((a, b) => Number(pendingIds.has(b.id)) - Number(pendingIds.has(a.id)));
  }
  const comingVotes = votes.filter((vote) => vote.status === VotingSessionStatus.READY);
  return { shownVotes, comingVotes };
}

/** One row for a vote that did not open yet, with the details in a window. */
function ComingVote({ vote }: { vote: ReturnType<typeof useCurrentVotes>[number] }) {
  const { t } = useTranslation();
  return (
    <DetailDialog
      title={vote.name}
      label={
        <>
          <Vote className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{vote.name}</span>
        </>
      }
      description={t(statusKey(vote))}
      variant="ghost"
      className={menuRow}
    >
      <Suspense fallback={<Skeleton className="h-32 w-full" />}>
        <CurrentVote summary={vote} isRow />
      </Suspense>
    </DetailDialog>
  );
}

/**
 * What the item is about and the people: who speaks and who waits. An item with a topic has the
 * view of that topic around them, so that nobody has to go there to ask. The same for everybody;
 * rights only add buttons.
 */
function Plenary({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  usePageTitle(t('now.title'));
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const [isAsking, setIsAsking] = useState(false);
  const [isProposing, setIsProposing] = useState(false);
  const [isInSettings, setIsInSettings] = useState(false);
  const [settling, setSettling] = useState<Settling | null>(null);
  const { canManage, motions } = agenda;
  const { current } = programmePosition(agenda);
  const { shownVotes, comingVotes } = useVotesOfNow(eventId, current?.votingSession?.id ?? null);
  const hasVote = shownVotes.length > 0;
  const ownMotions = motions.waiting.filter((motion) => canManage || motion.isOwn);
  const matter =
    current &&
    itemMatter(current, { proposals: config.hideProposals, topics: config.hideQATopics });
  const hasMatter = matter?.hasAny ?? false;
  const hasMain =
    hasVote ||
    comingVotes.length > 0 ||
    !!motions.open ||
    ownMotions.length > 0 ||
    !!agenda.streamUrl ||
    hasMatter;
  const main = (
    <CurrentMatters
      agenda={agenda}
      eventId={eventId}
      change={change}
      shownVotes={shownVotes}
      comingVotes={comingVotes}
      ownMotions={ownMotions}
    />
  );
  const about = current && matter && hasMatter && (
    <AboutItem key={current.id} item={current} matter={matter} />
  );
  const people = current && (
    <div className="space-y-5">
      <SpeakingNow agenda={agenda} change={change} />
      <Section title={t('agenda.speakersList')}>
        <SpeakersList
          agenda={agenda}
          change={change}
          onAsk={() => setIsAsking(true)}
          onSettings={() => setIsInSettings(true)}
          onSettle={setSettling}
        />
        <OtherMotions agenda={agenda} />
      </Section>
    </div>
  );

  return (
    <>
      <NowHeader
        agenda={agenda}
        eventId={eventId}
        change={change}
        onPropose={() => setIsProposing(true)}
        isSecondary={hasVote}
      />
      {current && matter?.topicId ? (
        <TopicPanel
          key={matter.topicId}
          topicId={matter.topicId}
          pageTitle={current.title}
          before={main}
          details={about}
          after={people}
        />
      ) : (
        <div
          className={
            current && hasMain
              ? 'grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_24rem]'
              : 'max-w-3xl space-y-5'
          }
        >
          <div className="min-w-0 space-y-5 empty:hidden sm:space-y-6">
            {main}
            {about}
            {/* Between two items the page would be empty otherwise. */}
            {!current && <ProgrammeSteps agenda={agenda} />}
          </div>
          {people}
        </div>
      )}
      {isProposing && (
        <MotionDialog agenda={agenda} change={change} onClose={() => setIsProposing(false)} />
      )}
      {/* Here, so that they stay open when the assembly goes on to a vote or another item. */}
      <Dialog open={isInSettings} onOpenChange={setIsInSettings}>
        <DialogContent>
          <DialogTitle>{t('agenda.listSettings')}</DialogTitle>
          <ChairControls agenda={agenda} change={change} />
        </DialogContent>
      </Dialog>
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

/** What the assembly deals with at this moment: votes and motions, and the stream. */
function CurrentMatters({
  agenda,
  eventId,
  change,
  shownVotes,
  comingVotes,
  ownMotions,
}: {
  agenda: AgendaDto;
  eventId: string;
  change: AgendaMutation;
  ownMotions: AgendaDto['motions']['waiting'];
} & ReturnType<typeof useVotesOfNow>) {
  const { t } = useTranslation();
  const { motions } = agenda;
  const isItemOpen = programmePosition(agenda).current !== undefined;
  return (
    <>
      <div aria-live="polite" className="empty:absolute">
        {isItemOpen && (shownVotes.length > 0 || motions.open) && agenda.speaking?.isOwn && (
          <Alert variant="success">{t('now.youSpeak')}</Alert>
        )}
      </div>
      {shownVotes.length > 0 && (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          {shownVotes.map((vote, index) => (
            <CurrentVote key={vote.id} summary={vote} isPrimary={index === 0} />
          ))}
        </Suspense>
      )}
      <div aria-live="polite" className="empty:absolute">
        {isItemOpen && motions.open && (
          <OpenMotion
            eventId={eventId}
            motion={motions.open}
            canManage={agenda.canManage}
            canPropose={agenda.canPropose}
            change={change}
          />
        )}
      </div>
      {/* Keep this region mounted so that new requests are announced. */}
      <div aria-live="polite" className="space-y-4 empty:absolute">
        {isItemOpen &&
          ownMotions.map((motion) => (
            <WaitingMotion key={motion.id} motion={motion} agenda={agenda} change={change} />
          ))}
      </div>
      <LiveStream url={agenda.streamUrl} />
      {comingVotes.map((vote) => (
        <ComingVote key={vote.id} vote={vote} />
      ))}
    </>
  );
}
