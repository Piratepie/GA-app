import type { AgendaDto } from '@ga-app/shared';
import { Hand, Mic, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import type { useChangeAgenda } from './api';
import { SpeakerName } from './SpeakerName';
import { SpeakingClock } from './SpeakingClock';

interface Props {
  agenda: AgendaDto;
  change: ReturnType<typeof useChangeAgenda>;
}

/** Who speaks and for how long, and the next step: for the chair, or for somebody who wants to speak. */
export function Floor({ agenda, change }: Props) {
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
        </div>
        {speaking?.calledAt && !motions.open && (
          <SpeakingClock
            calledAt={speaking.calledAt}
            serverNow={agenda.now}
            limitSeconds={agenda.speakingSeconds}
            className="shrink-0 text-2xl font-bold"
            lateClassName="text-red-800"
          />
        )}
      </div>
      {motions.open && (
        <p className="font-semibold text-amber-950">{t('agenda.motions.suspended')}</p>
      )}
      {canManage ? (
        <ChairSteps agenda={agenda} change={change} />
      ) : (
        <AskForFloor agenda={agenda} change={change} />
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

export function WaitingList({ agenda, change }: Props) {
  const { t } = useTranslation();
  const { waiting, canManage } = agenda;
  return (
    <ol className="divide-y divide-border">
      {waiting.map((speaker, index) => (
        <li key={speaker.id} className="flex items-start gap-2 py-3">
          <span className="w-6 shrink-0 text-right tabular-nums">{index + 1}.</span>
          <div className="min-w-0 flex-1">
            <SpeakerName speaker={speaker} />
          </div>
          {/* The first one has the large button above the list */}
          {canManage && index > 0 && (
            <RowButton
              label={t('agenda.giveFloorTo', { name: speaker.name })}
              icon={Mic}
              disabled={change.isPending}
              onClick={() => change.mutate({ action: 'giveFloor', id: speaker.id })}
            />
          )}
          {canManage && !speaker.isOwn && (
            <RowButton
              label={t('agenda.removeSpeaker', { name: speaker.name })}
              icon={X}
              disabled={change.isPending}
              onClick={() => change.mutate({ action: 'removeSpeaker', id: speaker.id })}
            />
          )}
        </li>
      ))}
    </ol>
  );
}

function RowButton({
  label,
  icon: Icon,
  ...props
}: {
  label: string;
  icon: typeof Mic;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="-my-2"
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}

/** The button to join the list, or somebody's place on it. */
export function AskForFloor({ agenda, change }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const place = agenda.waiting.findIndex((speaker) => speaker.isOwn);
  const own = agenda.waiting[place];
  if (user?.isBanned) return null;
  if (own) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-4 py-2">
        <p role="status" className="font-semibold">
          {t('agenda.yourPlace', { place: place + 1 })}
        </p>
        <Button
          variant="link"
          className="px-0"
          disabled={change.isPending}
          onClick={() => change.mutate({ action: 'removeSpeaker', id: own.id })}
        >
          {t('agenda.withdraw')}
        </Button>
      </div>
    );
  }
  return (
    <Button
      className="w-full"
      size="lg"
      variant={agenda.canManage ? 'outline' : 'default'}
      disabled={change.isPending || (!agenda.isListOpen && !agenda.canManage)}
      onClick={() => change.mutate({ action: 'requestFloor', input: { type: 'SPEAK' } })}
    >
      <Hand className="h-5 w-5" aria-hidden="true" />
      {t('agenda.askFloor')}
    </Button>
  );
}

/** For somebody who was named: goes before the others, also when the list is closed. */
export function RespondButton({ agenda, change }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (user?.isBanned || agenda.waiting.some((speaker) => speaker.isOwn)) return null;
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
