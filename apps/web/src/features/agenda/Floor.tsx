import type { AgendaDto, SpeakerDto } from '@ga-app/shared';
import { Hand, Mic } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import type { useChangeAgenda } from './api';
import { SettledNote, SettledQuestions } from './SettledQuestions';
import type { Settling } from './SettleQuestionDialog';
import { SpeakerContext } from './SpeakerContext';
import { SpeakerName } from './SpeakerName';
import { SpeakerRow } from './SpeakerRow';
import { SpeakerSubject } from './SpeakerSubject';
import { SpeakingClock } from './SpeakingClock';

interface Props {
  agenda: AgendaDto;
  change: ReturnType<typeof useChangeAgenda>;
}

/** These open a dialog, which the page keeps, so that it stays when the floor moves to a row. */
interface SettleProps extends Props {
  onSettle: (settling: Settling) => void;
}
interface AskProps extends SettleProps {
  onAsk: () => void;
}

/** Who speaks and for how long, and the next step: for the chair, or for somebody who wants to speak. */
export function Floor({ agenda, change, onAsk, onSettle }: AskProps) {
  const { t } = useTranslation();
  const { speaking, canManage, motions } = agenda;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0" aria-live="polite">
          <h2 className="font-sans text-sm font-semibold text-muted-foreground">
            {t(speaking?.isOwn ? 'now.youSpeak' : 'agenda.speakingNow')}
          </h2>
          <div className="mt-1 text-2xl">
            {speaking ? <SpeakerName speaker={speaking} /> : <p>{t('agenda.nobodySpeaking')}</p>}
          </div>
          {speaking && <SpeakerSubject speaker={speaking} className="mt-1 text-lg" />}
        </div>
        {speaking?.calledAt && !motions.open && (
          <SpeakingClock
            calledAt={speaking.calledAt}
            serverNow={agenda.now}
            limitSeconds={agenda.speakingSeconds}
            className="shrink-0 text-2xl font-bold"
            lateClassName="text-danger"
          />
        )}
      </div>
      {speaking && <SpeakerContext speaker={speaking} isOpen />}
      {motions.open && (
        <p className="font-semibold text-warning-text">{t('agenda.motions.suspended')}</p>
      )}
      {canManage ? (
        <ChairSteps agenda={agenda} change={change} />
      ) : (
        <AskForFloor agenda={agenda} change={change} onAsk={onAsk} onSettle={onSettle} />
      )}
    </div>
  );
}

function ChairSteps({ agenda, change }: Props) {
  const { t } = useTranslation();
  const next = agenda.waiting[0];
  if (!next && !agenda.speaking) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {next && (
        <Button
          size="lg"
          className="whitespace-normal"
          disabled={change.isPending}
          onClick={() => change.mutate({ action: 'giveFloor', id: next.id })}
        >
          {t('agenda.giveFloorTo', { name: next.name })}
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

export function WaitingList({ agenda, change, onSettle }: SettleProps) {
  const { t } = useTranslation();
  const { waiting, canManage, covered, rejected } = agenda;
  return (
    <>
      <ol className="divide-y divide-border">
        {waiting.map((speaker, index) => (
          <SpeakerRow key={speaker.id} speaker={speaker} place={index + 1}>
            {canManage && (
              <ActionBar
                isInRow
                label={nameWithTitle(speaker)}
                more={[
                  isQuestion(speaker) && {
                    label: t('agenda.settle.covered.button'),
                    onSelect: () => onSettle({ as: 'covered', question: speaker }),
                  },
                  isQuestion(speaker) &&
                    !speaker.isOwn && {
                      label: t('agenda.settle.rejected.button'),
                      isDestructive: true,
                      onSelect: () => onSettle({ as: 'rejected', question: speaker }),
                    },
                  // For a question of somebody else, the chair has to say why.
                  !isQuestion(speaker) &&
                    !speaker.isOwn && {
                      label: t('agenda.removeSpeaker'),
                      isDestructive: true,
                      disabled: change.isPending,
                      onSelect: () => change.mutate({ action: 'removeSpeaker', id: speaker.id }),
                    },
                ]}
              >
                {/* The first one has the large button above the list */}
                {index > 0 && (
                  <GiveFloorButton
                    name={nameWithTitle(speaker)}
                    disabled={change.isPending}
                    onClick={() => change.mutate({ action: 'giveFloor', id: speaker.id })}
                  />
                )}
              </ActionBar>
            )}
          </SpeakerRow>
        ))}
      </ol>
      <SettledQuestions
        summary={t('agenda.covered', { count: covered.length })}
        questions={covered}
        {...(canManage && {
          onReject: (question) => onSettle({ as: 'rejected', question }),
        })}
      />
      {canManage && (
        <SettledQuestions
          summary={t('agenda.rejected', { count: rejected.length })}
          questions={rejected}
        />
      )}
    </>
  );
}

const isQuestion = ({ kind }: SpeakerDto) => kind === 'QUESTION';

/** Tells apart several requests of the same person, for somebody who only hears the buttons. */
function nameWithTitle({ name, title }: SpeakerDto): string {
  return [name, title].filter(Boolean).join(': ');
}

function GiveFloorButton({
  name,
  ...props
}: {
  name: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const label = t('agenda.giveFloorTo', { name });
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} {...props}>
      <Mic className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}

/** Somebody's places on the list, and the button to join it. */
export function AskForFloor({ agenda, change, onAsk, onSettle }: AskProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const own = agenda.waiting.filter((speaker) => speaker.isOwn);
  const ownSettled = [...agenda.covered, ...agenda.rejected].filter(({ isOwn }) => isOwn);
  const places = own.map((speaker) => String(agenda.waiting.indexOf(speaker) + 1));
  if (user?.isBanned) return null;
  return (
    <div className="space-y-3">
      {own.length > 0 && (
        <div className="rounded-lg bg-surface px-4 py-2">
          <p role="status" className="py-1 font-semibold">
            {t('agenda.yourPlace', { place: new Intl.ListFormat(i18n.language).format(places) })}
          </p>
          <ul>
            {own.map((speaker) => (
              <li key={speaker.id} className="flex flex-wrap items-center justify-between gap-x-4">
                <div className="min-w-0">
                  <SpeakerSubject speaker={speaker} />
                </div>
                <div className="flex flex-wrap gap-x-4">
                  {isQuestion(speaker) && (
                    <Button
                      variant="link"
                      className="px-0"
                      aria-label={`${t('agenda.settle.covered.button')}: ${speaker.title}`}
                      onClick={() => onSettle({ as: 'covered', question: speaker })}
                    >
                      {t('agenda.settle.covered.button')}
                    </Button>
                  )}
                  <Button
                    variant="link"
                    className="px-0"
                    disabled={change.isPending}
                    aria-label={[t('agenda.withdraw'), speaker.title].filter(Boolean).join(': ')}
                    onClick={() => change.mutate({ action: 'removeSpeaker', id: speaker.id })}
                  >
                    {t('agenda.withdraw')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* Always there, because a screen reader only announces what changes inside it. */}
      <div role="status" className="empty:absolute">
        {ownSettled.length > 0 && (
          <ul className="space-y-2">
            {ownSettled.map((question) => (
              <li key={question.id} className="rounded-lg bg-surface px-4 py-3">
                <SpeakerSubject speaker={question} />
                <SettledNote question={question} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button
        className="w-full"
        size="lg"
        variant={agenda.canManage || own.length > 0 ? 'outline' : 'default'}
        disabled={change.isPending || (!agenda.isListOpen && !agenda.canManage)}
        onClick={onAsk}
      >
        <Hand className="h-5 w-5" aria-hidden="true" />
        {t(own.length > 0 ? 'agenda.askFloorAgain' : 'agenda.askFloor')}
      </Button>
    </div>
  );
}

/** For somebody who was named: goes before the others, also when the list is closed. */
export function RespondButton({ agenda, change }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (user?.isBanned || agenda.waiting.some(({ isOwn, type }) => isOwn && type === 'RESPONSE'))
    return null;
  return (
    <div className="space-y-1">
      <Button
        variant="outline"
        className="w-full"
        disabled={change.isPending}
        onClick={() => change.mutate({ action: 'requestFloor', input: { type: 'RESPONSE' } })}
      >
        {t('agenda.types.RESPONSE')}
      </Button>
      <p className="text-sm text-muted-foreground">{t('agenda.typeHints.RESPONSE')}</p>
    </div>
  );
}
