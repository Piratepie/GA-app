import type { AgendaDto } from '@ga-app/shared';
import { Hand } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/lib/AuthContext';
import { useChangeAgenda } from './api';
import { ChairControls } from './ChairControls';
import { SpeakerName } from './SpeakerName';
import { SpeakingClock } from './SpeakingClock';

/** Who speaks, who waits, and the button to join them. */
export function FloorCard({ agenda, eventId }: { agenda: AgendaDto; eventId: string }) {
  const { t } = useTranslation();
  const { speaking, waiting, canManage } = agenda;
  const change = useChangeAgenda(eventId);
  const { user } = useAuth();

  return (
    <Card className="space-y-5 p-5">
      <div aria-live="polite">
        <h2 className="text-sm font-semibold text-muted-foreground">{t('agenda.speakingNow')}</h2>
        <div className="mt-1 text-xl">
          {speaking ? <SpeakerName speaker={speaking} /> : <p>{t('agenda.nobodySpeaking')}</p>}
        </div>
      </div>
      {agenda.motions.open && (
        <p className="font-semibold text-warning-text">{t('agenda.motions.suspended')}</p>
      )}
      {speaking?.calledAt && !agenda.motions.open && (
        <SpeakingClock
          calledAt={speaking.calledAt}
          serverNow={agenda.now}
          limitSeconds={agenda.speakingSeconds}
          className="text-2xl font-bold"
          lateClassName="text-danger"
        />
      )}

      {canManage && <ChairControls agenda={agenda} change={change} />}

      <div>
        <h2 className="text-sm font-semibold text-muted-foreground">
          {t('agenda.waiting', { count: waiting.length })}
          {!agenda.isListOpen && ` (${t('agenda.listClosed')})`}
        </h2>
        <ol className="divide-y divide-border">
          {waiting.map((speaker, index) => (
            <li key={speaker.id} className="flex items-center gap-3 py-2">
              <span className="w-6 shrink-0 text-right tabular-nums">{index + 1}.</span>
              <div className="min-w-0 flex-1">
                <SpeakerName speaker={speaker} />
              </div>
              {canManage && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={change.isPending}
                  aria-label={t('agenda.giveFloorTo', { name: speaker.name })}
                  onClick={() => change.mutate({ action: 'giveFloor', id: speaker.id })}
                >
                  {t('agenda.giveFloor')}
                </Button>
              )}
              {(canManage || speaker.isOwn) && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={change.isPending}
                  aria-label={
                    speaker.isOwn
                      ? t('agenda.withdraw')
                      : t('agenda.removeSpeaker', { name: speaker.name })
                  }
                  onClick={() => change.mutate({ action: 'removeSpeaker', id: speaker.id })}
                >
                  {t(speaker.isOwn ? 'agenda.withdraw' : 'agenda.remove')}
                </Button>
              )}
            </li>
          ))}
        </ol>
      </div>
      {!user?.isBanned && <AskForFloor agenda={agenda} change={change} />}
    </Card>
  );
}

function AskForFloor({
  agenda,
  change,
}: {
  agenda: AgendaDto;
  change: ReturnType<typeof useChangeAgenda>;
}) {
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
    <div className="space-y-2">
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
      <div className="space-y-1">
        <Button
          variant="outline"
          className="w-full"
          disabled={change.isPending}
          onClick={() => change.mutate({ action: 'requestFloor', input: { type: 'RESPONSE' } })}
        >
          {t('agenda.types.RESPONSE')}
        </Button>
        <p className="text-xs text-muted-foreground">{t('agenda.typeHints.RESPONSE')}</p>
      </div>
    </div>
  );
}
