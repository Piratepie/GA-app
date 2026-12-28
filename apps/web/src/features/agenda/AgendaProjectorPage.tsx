import type { AgendaDto } from '@ga-app/shared';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { ProjectorVote, useCurrentVotes } from '@/features/voting';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { useAgenda } from './api';
import { MotionAuthor } from './MotionAuthor';
import { SpeakerContext } from './SpeakerContext';
import { SpeakerName } from './SpeakerName';
import { SpeakerSubject } from './SpeakerSubject';
import { SpeakingClock } from './SpeakingClock';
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
        <Screen agenda={agenda.data} receivedAt={agenda.dataUpdatedAt} />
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
  const { speaking, waiting } = agenda;
  const { open } = agenda.motions;
  const { config } = usePublicConfig();
  const { index, current, currentTime, next, nextTime } = currentAndNext(agenda, config.timezone);
  const votes = useCurrentVotes(
    agenda.event?.id ?? '',
    current?.votingSession?.id ?? null,
    !config.hideVoting,
  ).filter((vote) => vote.status !== 'READY');
  // Another vote can stay open for days, next to the item that people speak about.
  const isItemVoteOpen = votes.some(
    (vote) => vote.status === 'OPEN' && vote.id === current?.votingSession?.id,
  );
  const isOnlyVoting = isItemVoteOpen && !open && !speaking;

  return (
    <div className="flex flex-1 flex-col gap-10">
      <header className="space-y-3">
        <h1 className="text-4xl font-bold break-words lg:text-6xl">
          {current ? `${index + 1}. ${current.title}` : t('agenda.break')}
        </h1>
        {currentTime && (
          <p className="text-2xl lg:text-3xl">{t('agenda.plannedTime', { time: currentTime })}</p>
        )}
        {next && (
          <p
            className={cn(
              'break-words',
              // During a break, this is what everybody looks for.
              current ? 'text-lg text-muted-foreground lg:text-2xl' : 'text-3xl lg:text-5xl',
            )}
          >
            {nextTime
              ? t('agenda.upNextAt', { title: next.title, time: nextTime })
              : t('agenda.upNext', { title: next.title })}
          </p>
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
      {current && open && (
        <section className="space-y-3 rounded-xl border-4 border-amber-300 p-6">
          <h2 className="text-2xl font-semibold text-amber-300">
            {t(open.status === 'VOTING' ? 'agenda.motions.votingNow' : 'agenda.motions.openNow')}
          </h2>
          <p className="text-3xl font-bold lg:text-5xl">{t(`agenda.motions.kinds.${open.kind}`)}</p>
          {/* The chair opens this screen and may see more than the room should. */}
          {open.kind !== 'EXCLUDE' && (
            <>
              {open.text && <p className="text-2xl break-words lg:text-3xl">{open.text}</p>}
              <MotionAuthor motion={open} className="text-xl text-muted-foreground lg:text-2xl" />
            </>
          )}
        </section>
      )}
      {current && !isOnlyVoting && (
        <div
          className={cn(
            'grid flex-1 grid-cols-1 items-start gap-10',
            speaking?.context && !open
              ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'
              : 'lg:grid-cols-2',
          )}
        >
          <section className="space-y-4">
            <h2 className="text-2xl font-semibold text-esn-cyan">{t('agenda.speakingNow')}</h2>
            <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4">
              <div className="min-w-0 text-3xl lg:text-5xl">
                {speaking ? <SpeakerName speaker={speaking} /> : t('agenda.nobodySpeaking')}
              </div>
              {speaking?.calledAt && !open && (
                <SpeakingClock
                  calledAt={speaking.calledAt}
                  serverNow={agenda.now}
                  limitSeconds={agenda.speakingSeconds}
                  className="text-4xl font-bold lg:text-6xl"
                  lateClassName="text-red-300"
                />
              )}
            </div>
            {speaking && <SpeakerSubject speaker={speaking} className="text-2xl lg:text-4xl" />}
            {speaking && !open && (
              <div className={cn('text-2xl', speaking.context.length < 300 && 'lg:text-3xl')}>
                {/* Without its line breaks, so that the longest one fits as well. */}
                <SpeakerContext speaker={speaking} isOpen textClassName="whitespace-normal" />
              </div>
            )}
          </section>
          <section className="space-y-4">
            <h2 className="text-2xl font-semibold text-esn-cyan">
              {t('agenda.waiting', { count: waiting.length })}
              {!agenda.isListOpen && ` (${t('agenda.listClosed')})`}
            </h2>
            <ol className="space-y-4 text-2xl lg:text-3xl">
              {waiting.slice(0, SHOWN_WAITING).map((speaker, place) => (
                <li key={speaker.id} className="flex gap-4">
                  <span className="tabular-nums">{place + 1}.</span>
                  <div className="min-w-0">
                    <SpeakerName speaker={speaker} />
                    <SpeakerSubject speaker={speaker} />
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
