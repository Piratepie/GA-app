import { type AgendaDto, MotionKind, MotionStatus, VotingSessionStatus } from '@ga-app/shared';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { JoinCode } from '@/components/JoinCode';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { MovingList } from '@/components/ui/moving-list';
import { ProjectorVote, useCurrentVotes } from '@/features/voting';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { ItemClock } from './ItemClock';
import { MotionAuthor } from './MotionAuthor';
import { useAgenda } from './queries';
import { SpeakerName } from './SpeakerName';
import { SpeakerSubject } from './SpeakerSubject';
import { SpeakingClock } from './SpeakingClock';
import { ServerTime } from './serverTime';
import { currentAndNext } from './times';

const SHOWN_WAITING = 6;

/** For the big screen in the room: the item, the speaker with the clock, and who is next. */
export function AgendaProjectorPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const eventId = params.get('event') ?? '';
  const agenda = useAgenda(eventId);
  usePageTitle(t('nav.agenda'));

  return (
    <ProjectorFrame
      eventName={agenda.data?.event?.name}
      onClose={eventId ? `/agenda?event=${eventId}` : '/agenda'}
    >
      {agenda.data ? (
        <ServerTime value={{ now: agenda.data.now, receivedAt: agenda.dataUpdatedAt }}>
          <Screen agenda={agenda.data} receivedAt={agenda.dataUpdatedAt} />
        </ServerTime>
      ) : (
        <ProjectorMessage>
          {agenda.error ? errorMessage(agenda.error) : t('common.loading')}
        </ProjectorMessage>
      )}
    </ProjectorFrame>
  );
}

function Screen({ agenda, receivedAt }: { agenda: AgendaDto; receivedAt: number }) {
  const { t } = useTranslation();
  const { speaking } = agenda;
  const { open } = agenda.motions;
  const { config } = usePublicConfig();
  const { index, current, currentTime, next, nextTime } = currentAndNext(agenda, config.timezone);
  const votes = useCurrentVotes(
    agenda.event?.id ?? '',
    current?.votingSession?.id ?? null,
    !config.hideVoting,
  ).filter((vote) => vote.status !== VotingSessionStatus.READY);
  // Another vote can stay open for days, next to the item that people speak about.
  const isItemVoteOpen = votes.some(
    (vote) => vote.status === VotingSessionStatus.OPEN && vote.id === current?.votingSession?.id,
  );
  const isOnlyVoting = isItemVoteOpen && !open && !speaking;

  return (
    <div className="grid flex-1 items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-8">
        <header className="space-y-2">
          <h1 className="font-display text-4xl font-bold break-words lg:text-6xl">
            {current ? `${index + 1}. ${current.title}` : t('agenda.break')}
          </h1>
          {next && (
            <p
              className={cn(
                'wrap-anywhere',
                // During a break, this is what everybody looks for.
                current ? 'text-2xl text-muted-foreground' : 'text-3xl lg:text-5xl',
              )}
            >
              {nextTime
                ? t('agenda.upNextAt', { title: next.title, time: nextTime })
                : t('agenda.upNext', { title: next.title })}
            </p>
          )}
          {current && (
            <div className="flex flex-wrap items-center gap-x-8 gap-y-1 text-2xl lg:text-3xl">
              {currentTime && <p className="text-muted-foreground">{currentTime}</p>}
              <ItemClock item={current} className="text-2xl lg:text-3xl" />
            </div>
          )}
        </header>
        <Suspense>
          {votes.map((vote) => (
            <ProjectorVote
              key={vote.id}
              summary={vote}
              serverNow={agenda.now}
              receivedAt={receivedAt}
            />
          ))}
        </Suspense>
        {current && open && <OpenMotion motion={open} />}
        {current && !isOnlyVoting && (
          <Speaking
            speaker={speaking}
            limitSeconds={agenda.speakingSeconds}
            isInterrupted={open !== null}
          />
        )}
      </div>
      <div className="min-w-0 space-y-8">
        {agenda.event && (
          <JoinCode
            path={`/now?event=${agenda.event.id}`}
            caption={t('now.scan')}
            className="w-48 text-xl"
          />
        )}
        {current && !isOnlyVoting && <Waiting agenda={agenda} />}
      </div>
    </div>
  );
}

/** A motion of the room, which goes before the speeches. */
function OpenMotion({ motion }: { motion: NonNullable<AgendaDto['motions']['open']> }) {
  const { t } = useTranslation();
  return (
    <section className="space-y-3 rounded-xl border border-warning bg-warning-surface p-6 text-warning-text">
      <h2 className="text-2xl font-semibold">
        {t(
          motion.status === MotionStatus.VOTING
            ? 'agenda.motions.votingNow'
            : 'agenda.motions.openNow',
        )}
      </h2>
      <p className="text-3xl font-bold lg:text-5xl">{t(`agenda.motions.kinds.${motion.kind}`)}</p>
      {/* The chair opens this screen and may see more than the room should. */}
      {motion.kind !== MotionKind.EXCLUDE && (
        <>
          {motion.text && <p className="text-2xl break-words lg:text-3xl">{motion.text}</p>}
          <MotionAuthor motion={motion} className="text-xl text-muted-foreground lg:text-2xl" />
        </>
      )}
    </section>
  );
}

function Speaking({
  speaker,
  limitSeconds,
  isInterrupted,
}: {
  speaker: AgendaDto['speaking'];
  limitSeconds: number | null;
  /** A motion is open, so the clock of the speech stands still. */
  isInterrupted: boolean;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-3">
      <h2 className="text-2xl font-semibold text-accent-foreground">{t('agenda.speakingNow')}</h2>
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4">
        <div className="min-w-0 text-3xl lg:text-5xl">
          {speaker ? <SpeakerName speaker={speaker} /> : t('agenda.nobodySpeaking')}
        </div>
        {speaker?.calledAt && !isInterrupted && (
          <SpeakingClock
            startedAt={speaker.calledAt}
            limitSeconds={limitSeconds}
            className="text-3xl lg:text-5xl"
          />
        )}
      </div>
      {speaker && <SpeakerSubject speaker={speaker} className="text-2xl lg:text-4xl" />}
      {speaker?.context && !isInterrupted && (
        <p className={cn('text-2xl break-words', speaker.context.length < 300 && 'lg:text-3xl')}>
          {speaker.context}
        </p>
      )}
    </section>
  );
}

function Waiting({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  return (
    <section className="space-y-2">
      <h2 className="text-2xl font-semibold text-muted-foreground">
        {t('agenda.waiting', { count: agenda.waiting.length })}
        {!agenda.isListOpen && ` (${t('agenda.listClosed')})`}
      </h2>
      <MovingList as="ol" className="text-2xl">
        {agenda.waiting.slice(0, SHOWN_WAITING).map((speaker, place) => (
          <li key={speaker.id} data-row={speaker.id} className="flex gap-4 py-2">
            <span className="tabular-nums">{place + 1}.</span>
            <div className="min-w-0">
              <SpeakerName speaker={speaker} />
              <SpeakerSubject speaker={speaker} />
            </div>
          </li>
        ))}
      </MovingList>
    </section>
  );
}
