import { type AgendaDto, type SpeakerDto, SpeakerKind } from '@ga-app/shared';
import { Hand, Mic, Settings2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { MovingList } from '@/components/ui/moving-list';
import { useAuth } from '@/lib/AuthContext';
import type { AgendaMutation } from './queries';
import { SettledNote, SettledQuestions } from './SettledQuestions';
import type { Settling } from './SettleQuestionDialog';
import { SpeakerName } from './SpeakerName';
import { SpeakerRow } from './SpeakerRow';
import { SpeakerSubject } from './SpeakerSubject';
import { SpeakingClock } from './SpeakingClock';

interface Props {
  agenda: AgendaDto;
  change: AgendaMutation;
}

/** Who speaks, about what, and for how long. */
export function SpeakingNow({ agenda, change }: Props) {
  const { t } = useTranslation();
  const { speaking, canManage, motions } = agenda;
  const endSpeech = canManage && (
    <Button
      variant="outline"
      disabled={change.isPending}
      onClick={() => change.mutate({ action: 'endSpeech' })}
    >
      {t('agenda.endSpeech')}
    </Button>
  );
  return (
    <div aria-live="polite" className="empty:absolute">
      {speaking && (
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="font-sans text-sm font-semibold text-accent-foreground">
              {t(speaking.isOwn ? 'now.youSpeak' : 'agenda.speakingNow')}
            </h2>
          </div>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 basis-56">
              <div className="text-xl leading-snug">
                <SpeakerName speaker={speaking} />
              </div>
              <SpeakerSubject speaker={speaking} className="mt-2" />
              {speaking.context && (
                <p className="mt-1 break-words whitespace-pre-wrap">{speaking.context}</p>
              )}
              {motions.open && (
                <p className="mt-2 font-semibold text-warning-text">
                  {t('agenda.motions.suspended')}
                </p>
              )}
            </div>
          </div>
          {speaking.calledAt && !motions.open ? (
            // The time changes every second, which nobody wants to hear.
            <div aria-live="off" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <SpeakingClock startedAt={speaking.calledAt} limitSeconds={agenda.speakingSeconds} />
              {endSpeech}
            </div>
          ) : (
            <div className="mt-3 empty:hidden">{endSpeech}</div>
          )}
        </div>
      )}
    </div>
  );
}

/** Who waits, in order, and the button to join them. */
export function SpeakersList({
  agenda,
  change,
  onAsk,
  onSettings,
  onSettle,
}: Props & {
  /** These open a dialog, which the page keeps, so that the next item does not close it. */
  onAsk: () => void;
  onSettings: () => void;
  onSettle: (settling: Settling) => void;
}) {
  const { t } = useTranslation();
  const { waiting, covered, rejected, canManage } = agenda;
  const ownSettled = [...covered, ...rejected].filter(({ isOwn }) => isOwn);
  /** Who asked a question has to hear why it leaves the list. Anything else can just be removed. */
  const chairActions = (speaker: SpeakerDto) =>
    isQuestion(speaker)
      ? [
          {
            label: t('agenda.settle.covered.button'),
            onSelect: () => onSettle({ as: 'covered', question: speaker }),
          },
          {
            label: t('agenda.settle.rejected.button'),
            isDestructive: true,
            onSelect: () => onSettle({ as: 'rejected', question: speaker }),
          },
        ]
      : [
          {
            label: t('agenda.removeSpeaker'),
            isDestructive: true,
            disabled: change.isPending,
            onSelect: () => change.mutate({ action: 'removeSpeaker', id: speaker.id }),
          },
        ];
  return (
    <div className="space-y-2">
      <ListHeader agenda={agenda} change={change} onAsk={onAsk} onSettings={onSettings} />
      {/* Always there, because a screen reader only announces what changes inside it. */}
      <div role="status" className="empty:absolute">
        {ownSettled.length > 0 && (
          <ul className="space-y-2">
            {ownSettled.map((question) => (
              <li key={question.id} className="rounded-control bg-surface px-3 py-2">
                <SpeakerSubject speaker={question} />
                <SettledNote question={question} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <MovingList as="ol" className="empty:hidden">
        {waiting.map((speaker, index) => (
          <SpeakerRow
            key={speaker.id}
            speaker={speaker}
            place={index + 1}
            below={
              speaker.isOwn && <OwnRequest speaker={speaker} change={change} onSettle={onSettle} />
            }
          >
            {canManage && (
              <ActionBar
                isInRow
                label={nameWithTitle(speaker)}
                more={speaker.isOwn ? [] : chairActions(speaker)}
              >
                <GiveFloorButton
                  name={nameWithTitle(speaker)}
                  // The one whose turn it is stands out.
                  variant={index === 0 ? 'default' : 'ghost'}
                  disabled={change.isPending}
                  onClick={() => change.mutate({ action: 'giveFloor', id: speaker.id })}
                />
              </ActionBar>
            )}
          </SpeakerRow>
        ))}
      </MovingList>
      <SettledQuestions
        title={t('agenda.covered', { count: covered.length })}
        questions={covered}
        {...(canManage && { change })}
      />
      {canManage && (
        <SettledQuestions
          title={t('agenda.rejected', { count: rejected.length })}
          questions={rejected}
        />
      )}
    </div>
  );
}

/** How many wait, your own place among them, and the button to join. */
function ListHeader({
  agenda,
  change,
  onAsk,
  onSettings,
}: Props & { onAsk: () => void; onSettings: () => void }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { waiting, canManage, isListOpen } = agenda;
  const places = waiting.flatMap(({ isOwn }, index) => (isOwn ? [String(index + 1)] : []));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {t('agenda.waiting', { count: waiting.length })}
          {!isListOpen && ` (${t('agenda.listClosed')})`}
        </p>
        <div className="flex items-center gap-1">
          {canManage && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('agenda.listSettings')}
              title={t('agenda.listSettings')}
              onClick={onSettings}
            >
              <Settings2 className="size-4" aria-hidden="true" />
            </Button>
          )}
          {!user?.isBanned && (
            <Button
              variant={places.length > 0 ? 'outline' : 'default'}
              disabled={change.isPending || (!isListOpen && !canManage)}
              onClick={onAsk}
            >
              <Hand className="size-4" aria-hidden="true" />
              {t(places.length > 0 ? 'agenda.askFloorAgain' : 'agenda.askFloor')}
            </Button>
          )}
        </div>
      </div>
      {places.length > 0 && (
        <p role="status" className="font-semibold">
          {t('agenda.yourPlace', { place: new Intl.ListFormat(i18n.language).format(places) })}
        </p>
      )}
    </>
  );
}

/** What somebody can do with a request of their own. */
function OwnRequest({
  speaker,
  change,
  onSettle,
}: {
  speaker: SpeakerDto;
  change: AgendaMutation;
  onSettle: (settling: Settling) => void;
}) {
  const { t } = useTranslation();
  return (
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
  );
}

const isQuestion = ({ kind }: SpeakerDto) => kind === SpeakerKind.QUESTION;

/** Tells apart several requests of the same person, for somebody who only hears the buttons. */
function nameWithTitle({ name, title }: SpeakerDto): string {
  return [name, title].filter(Boolean).join(': ');
}

function GiveFloorButton({
  name,
  ...props
}: {
  name: string;
  variant: 'default' | 'ghost';
  disabled: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const label = t('agenda.giveFloorTo', { name });
  return (
    <Button size="icon" aria-label={label} title={label} {...props}>
      <Mic className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}
