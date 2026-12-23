import type { AgendaDto, SpeakerDto } from '@ga-app/shared';
import { Hand, Megaphone, Mic, X } from 'lucide-react';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Disclosure, DisclosureList } from '@/components/ui/disclosure';
import { Skeleton } from '@/components/ui/skeleton';
import { CurrentVotes, useCurrentVotes } from '@/features/voting';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useAgenda, useChangeAgenda } from './api';
import { ChairControls } from './ChairControls';
import { ItemLinks } from './ItemLinks';
import { LiveStream } from './LiveStream';
import { MotionDialog } from './MotionDialog';
import { DismissButton, MotionText, OpenMotion, WithdrawButton } from './MotionsCard';
import { SpeakerName } from './SpeakerName';
import { SpeakingClock } from './SpeakingClock';

type Change = ReturnType<typeof useChangeAgenda>;

/** The one page to keep open during the plenary. It follows the chair by itself. */
export function NowPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [params] = useSearchParams();
  const { data: agenda, error } = useAgenda(params.get('event') ?? '');

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {!agenda?.event && <h1 className="text-2xl font-bold">{t('now.title')}</h1>}
      {!agenda && !error && <Skeleton className="h-64 w-full" />}
      {!agenda && error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {agenda && !agenda.event && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {agenda?.event &&
        (agenda.canManage || agenda.isPublished ? (
          <Plenary agenda={agenda} eventId={agenda.event.id} />
        ) : (
          <Alert variant="info">{t('agenda.notPublished')}</Alert>
        ))}
    </div>
  );
}

/** One thing at a time gets the frame: an open vote, a point of order, or who speaks. */
function Plenary({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const { user } = useAuth();
  const [proposing, setProposing] = useState(false);
  const { canManage, canPropose, speaking, waiting, motions } = agenda;
  const current = agenda.items.find((item) => item.id === agenda.currentItemId);
  const linkedId = current?.votingSession?.id ?? null;
  const votes = useCurrentVotes(eventId, linkedId);
  const showsVotes = !config.hideVoting;
  const openVote = showsVotes && votes.some((vote) => vote.status === 'OPEN');
  const otherVote = showsVotes && !openVote ? votes[0] : undefined;
  // The others only see how many wait, until the chair takes one up.
  const myMotions = motions.waiting.filter((motion) => canManage || motion.isOwn);
  const speakersAreMain = current && !openVote && !motions.open;
  const limit = agenda.speakingSeconds
    ? t('agenda.limit', {
        time: `${Math.floor(agenda.speakingSeconds / 60)}:${String(agenda.speakingSeconds % 60).padStart(2, '0')}`,
      })
    : t('agenda.noLimit');

  return (
    <>
      <Header agenda={agenda} eventId={eventId} change={change} />
      {myMotions.map((motion) => (
        <div
          key={motion.id}
          className="space-y-3 rounded-xl border border-amber-700 bg-amber-50 p-4 text-amber-950"
        >
          <MotionText motion={motion} />
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <>
                <Button
                  disabled={change.isPending || motions.open !== null}
                  onClick={() =>
                    change.mutate({
                      action: 'updateMotion',
                      id: motion.id,
                      input: { status: 'OPEN' },
                    })
                  }
                >
                  {t('agenda.motions.takeUp')}
                </Button>
                <DismissButton motion={motion} change={change} />
              </>
            )}
            {motion.isOwn && <WithdrawButton motion={motion} change={change} />}
          </div>
        </div>
      ))}
      {openVote && (
        <Suspense fallback={null}>
          <CurrentVotes eventId={eventId} linkedSessionId={linkedId} />
        </Suspense>
      )}
      {motions.open && (
        <OpenMotion
          eventId={eventId}
          motion={motions.open}
          canManage={canManage}
          canPropose={canPropose}
          change={change}
        />
      )}
      {speakersAreMain && (
        <Card className="space-y-5 border-2 border-primary p-5">
          <Speaking agenda={agenda} />
          {canManage && <ChairSteps agenda={agenda} change={change} />}
          {canManage && <Waiting agenda={agenda} change={change} />}
          {!canManage && !user?.isBanned && <AskForFloor agenda={agenda} change={change} />}
        </Card>
      )}
      <DisclosureList>
        {current && !(speakersAreMain && canManage) && (
          <Disclosure
            title={t('agenda.speakersList')}
            fact={t('agenda.waiting', { count: waiting.length })}
          >
            <div className="space-y-4">
              {!speakersAreMain && speaking && <Speaking agenda={agenda} />}
              {!speakersAreMain && canManage && <ChairSteps agenda={agenda} change={change} />}
              <Waiting agenda={agenda} change={change} />
              {!speakersAreMain && !canManage && !user?.isBanned && (
                <AskForFloor agenda={agenda} change={change} />
              )}
            </div>
          </Disclosure>
        )}
        {current && canManage && (
          <Disclosure
            title={t('agenda.listSettings')}
            fact={t(agenda.isListOpen ? 'agenda.listSettingsOpen' : 'agenda.listSettingsClosed', {
              limit,
            })}
          >
            <ChairControls agenda={agenda} change={change} />
          </Disclosure>
        )}
        {current && !user?.isBanned && (
          <Disclosure
            title={t('agenda.otherWays')}
            fact={
              motions.waiting.length > 0 &&
              t('agenda.motions.waiting', { count: motions.waiting.length })
            }
          >
            <div className="space-y-3">
              <div className="space-y-1">
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={change.isPending}
                  onClick={() =>
                    change.mutate({ action: 'requestFloor', input: { type: 'RESPONSE' } })
                  }
                >
                  {t('agenda.types.RESPONSE')}
                </Button>
                <p className="text-sm text-muted-foreground">{t('agenda.typeHints.RESPONSE')}</p>
              </div>
              {(canManage || canPropose) && (
                <Button variant="outline" className="w-full" onClick={() => setProposing(true)}>
                  <Megaphone className="h-5 w-5" aria-hidden="true" />
                  {t('agenda.motions.propose')}
                </Button>
              )}
            </div>
          </Disclosure>
        )}
        {otherVote && (
          <Disclosure title={otherVote.name} fact={t(`voting.status.${otherVote.status}`)}>
            <Suspense fallback={null}>
              <CurrentVotes eventId={eventId} linkedSessionId={linkedId} />
            </Suspense>
          </Disclosure>
        )}
        {agenda.streamUrl && (
          <Disclosure title={t('stream.title')}>
            <LiveStream url={agenda.streamUrl} />
          </Disclosure>
        )}
      </DisclosureList>
      {proposing && (
        <MotionDialog agenda={agenda} change={change} onClose={() => setProposing(false)} />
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
  const { config } = usePublicConfig();
  const index = agenda.items.findIndex((item) => item.id === agenda.currentItemId);
  const current = agenda.items[index];
  const next = agenda.items.slice(index + 1).find((item) => !item.isDone);
  return (
    <header className="space-y-2">
      <p className="text-sm font-semibold text-muted-foreground">
        {current
          ? t('now.itemOf', { number: index + 1, total: agenda.items.length })
          : t('now.betweenItems')}
      </p>
      <h1 className="text-3xl font-bold break-words" aria-live="polite">
        {current?.title ?? t('now.noItem')}
      </h1>
      {current?.description && (
        <details>
          <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-esn-cyan-text">
            {t('now.aboutItem')}
          </summary>
          <p className="break-words whitespace-pre-wrap">{current.description}</p>
          <ItemLinks item={{ ...current, votingSession: null }} />
        </details>
      )}
      {agenda.canManage && (
        <ActionBar
          label={t('agenda.manage')}
          more={[
            index >= 0 && {
              label: t('agenda.finishItem'),
              onSelect: () => change.mutate({ action: 'current', itemId: null }),
            },
            { label: t('agenda.projector'), to: `/agenda/projector?event=${eventId}` },
            !config.hideVoting && {
              label: t('startingCountry.title'),
              to: `/voting/starting-country?event=${eventId}`,
            },
          ]}
        >
          {next && (
            <Button
              variant={index < 0 ? 'default' : 'outline'}
              className="whitespace-normal"
              disabled={change.isPending}
              onClick={() => change.mutate({ action: 'current', itemId: next.id })}
            >
              {t(index < 0 ? 'agenda.startWith' : 'agenda.nextItem', { title: next.title })}
            </Button>
          )}
        </ActionBar>
      )}
    </header>
  );
}

// TRIAL: title and context come from the thread that adds them to the speakers' list
type WithSubject = SpeakerDto & { title?: string; context?: string };

function Speaking({ agenda }: { agenda: AgendaDto }) {
  const { t } = useTranslation();
  const speaking = agenda.speaking as WithSubject | null;
  return (
    <div aria-live="polite">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-sans text-sm font-semibold text-muted-foreground">
            {t(speaking?.isOwn ? 'now.youSpeak' : 'agenda.speakingNow')}
          </h2>
          <div className="mt-1 text-2xl">
            {speaking ? <SpeakerName speaker={speaking} /> : <p>{t('agenda.nobodySpeaking')}</p>}
          </div>
        </div>
        {speaking?.calledAt && !agenda.motions.open && (
          <SpeakingClock
            calledAt={speaking.calledAt}
            serverNow={agenda.now}
            limitSeconds={agenda.speakingSeconds}
            className="shrink-0 text-2xl font-bold"
            lateClassName="text-red-800"
          />
        )}
      </div>
      {speaking?.title && (
        <details className="mt-3">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2">
            {speaking.title}
          </summary>
          <p className="pt-1 text-muted-foreground">{speaking.context}</p>
        </details>
      )}
    </div>
  );
}

function ChairSteps({ agenda, change }: { agenda: AgendaDto; change: Change }) {
  const { t } = useTranslation();
  const next = agenda.waiting[0];
  return (
    <div className="flex flex-wrap gap-2">
      {next && (
        <Button
          size="lg"
          disabled={change.isPending}
          onClick={() => change.mutate({ action: 'giveFloor', id: next.id })}
        >
          {t('agenda.nextSpeaker', { name: next.name })}
        </Button>
      )}
      {agenda.speaking && (
        <Button
          size="lg"
          variant="outline"
          disabled={change.isPending}
          onClick={() => change.mutate({ action: 'endSpeech' })}
        >
          {t('agenda.endSpeech')}
        </Button>
      )}
    </div>
  );
}

function Waiting({ agenda, change }: { agenda: AgendaDto; change: Change }) {
  const { t } = useTranslation();
  const { waiting, canManage } = agenda;
  return (
    <div>
      {canManage && (
        <h2 className="font-sans text-sm font-semibold text-muted-foreground">
          {t('agenda.waiting', { count: waiting.length })}
          {!agenda.isListOpen && ` (${t('agenda.listClosed')})`}
        </h2>
      )}
      <ol className="divide-y divide-border">
        {(waiting as WithSubject[]).map((speaker, index) => (
          <li key={speaker.id} className="flex items-start gap-3 py-3">
            <span className="w-5 shrink-0 text-right tabular-nums">{index + 1}.</span>
            <div className="min-w-0 flex-1">
              <SpeakerName speaker={speaker} />
              {speaker.title && (
                <details>
                  <summary className="flex min-h-9 w-fit cursor-pointer items-center gap-2 text-sm">
                    {speaker.title}
                  </summary>
                  <p className="pt-1 text-sm text-muted-foreground">{speaker.context}</p>
                </details>
              )}
            </div>
            {canManage && index > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="-my-1"
                title={t('agenda.giveFloor')}
                disabled={change.isPending}
                aria-label={t('agenda.giveFloorTo', { name: speaker.name })}
                onClick={() => change.mutate({ action: 'giveFloor', id: speaker.id })}
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
            {(canManage || speaker.isOwn) && (
              <Button
                variant="ghost"
                size="icon"
                className="-my-1"
                disabled={change.isPending}
                aria-label={
                  speaker.isOwn
                    ? t('agenda.withdraw')
                    : t('agenda.removeSpeaker', { name: speaker.name })
                }
                onClick={() => change.mutate({ action: 'removeSpeaker', id: speaker.id })}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function AskForFloor({ agenda, change }: { agenda: AgendaDto; change: Change }) {
  const { t } = useTranslation();
  const place = agenda.waiting.findIndex((speaker) => speaker.isOwn);
  if (place >= 0) {
    return (
      <p role="status" className="rounded-lg bg-surface px-4 py-3 font-semibold">
        {t('agenda.yourPlace', { place: place + 1 })}
      </p>
    );
  }
  return (
    <Button
      className="w-full"
      size="lg"
      disabled={change.isPending || !agenda.isListOpen}
      onClick={() => change.mutate({ action: 'requestFloor', input: { type: 'SPEAK' } })}
    >
      <Hand className="h-5 w-5" aria-hidden="true" />
      {t('agenda.askFloor')}
    </Button>
  );
}
