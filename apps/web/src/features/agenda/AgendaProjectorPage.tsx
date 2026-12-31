import { type AgendaDto, VotingSessionStatus } from '@ga-app/shared';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { JoinCode } from '@/components/JoinCode';
import { ProjectorFrame, ProjectorMessage } from '@/components/layout/ProjectorFrame';
import { ProjectorVote, useCurrentVotes } from '@/features/voting';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { usePageTitle } from '@/lib/usePageTitle';
import { ItemClock } from './ItemClock';
import { useAgenda } from './queries';
import { ServerTime } from './serverTime';
import { currentAndNext } from './times';

const SHOWN_ITEMS = 6;

/** For the big screen in the room: the item with its clock, the vote, and what comes next. */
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
  const { config } = usePublicConfig();
  const { index, current, currentTime, next, nextTime } = currentAndNext(agenda, config.timezone);
  const votes = useCurrentVotes(
    agenda.event?.id ?? '',
    current?.votingSession?.id ?? null,
    !config.hideVoting,
  ).filter((vote) => vote.status !== VotingSessionStatus.READY);
  // Another vote can stay open for days, next to the item that the room deals with.
  const isItemVoteOpen = votes.some(
    (vote) => vote.status === VotingSessionStatus.OPEN && vote.id === current?.votingSession?.id,
  );

  return (
    <div className="grid flex-1 items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0 space-y-10">
        <header className="space-y-2">
          <h1 className="font-display text-3xl font-semibold break-words">
            {current ? `${index + 1}. ${current.title}` : t('agenda.break')}
          </h1>
          {next && (
            <p
              className={cn(
                'wrap-anywhere',
                // During a break, this is what everybody looks for.
                current ? 'text-lg text-muted-foreground' : 'text-2xl',
              )}
            >
              {nextTime
                ? t('agenda.upNextAt', { title: next.title, time: nextTime })
                : t('agenda.upNext', { title: next.title })}
            </p>
          )}
          {current && (
            <div className="flex flex-wrap items-center gap-x-8 gap-y-1 text-xl">
              {currentTime && <p className="text-muted-foreground">{currentTime}</p>}
              <ItemClock item={current} />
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
        {!isItemVoteOpen && <StillToCome agenda={agenda} />}
      </div>
      <div className="min-w-0 space-y-8">
        {agenda.event && (
          <JoinCode
            path={`/now?event=${agenda.event.id}`}
            caption={t('now.scan')}
            className="w-40 text-base"
          />
        )}
      </div>
    </div>
  );
}

/** What the assembly still has to do after this. */
function StillToCome({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  const items = agenda.items.filter((item) => !item.isDone && item.id !== agenda.currentItemId);
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="text-xl font-semibold">{t('agenda.programme')}</h2>
      <ul className="mt-2 divide-y divide-border text-lg">
        {items.slice(0, SHOWN_ITEMS).map((item) => (
          <li key={item.id} className="py-4 wrap-anywhere">
            {item.title}
          </li>
        ))}
      </ul>
    </section>
  );
}
