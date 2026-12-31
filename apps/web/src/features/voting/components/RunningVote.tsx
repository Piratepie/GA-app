import type { VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Figures } from '@/components/ui/figures';
import { useToast } from '@/components/ui/toast';
import { formatTime, formatWeekday } from '@/lib/dates';
import { useNotifyError } from '@/lib/useNotifyError';
import { canInVote, VotingAction } from '../domain/access';
import { countTurnout } from '../domain/turnout';
import { useExtendSession, useSessionAction } from '../queries';
import { Turnout } from './Turnout';

const EXTENSIONS = [5, 10, 30] as const;

/** Counts from the current end, so when two people do it at once the vote gets the time only once. */
const minutesLater = (end: string, minutes: number) =>
  new Date(Date.parse(end) + minutes * 60_000).toISOString();

/** For whoever runs an open vote: how many voted, until when, more time, and stopping it. */
export function RunningVote({
  session,
  isOnManagePage = false,
}: {
  session: VotingSessionDto;
  /** The page of the vote also says how many opened the ballot, and since when it goes on. */
  isOnManagePage?: boolean;
}) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const { notify } = useToast();
  const extendSession = useExtendSession(session.id);
  const action = useSessionAction(session.id);
  const [stopping, setStopping] = useState(false);
  const canRun = canInVote(session, VotingAction.Run);
  const { voted, total } = countTurnout(session);
  /** The time large, and the day below it. */
  const at = (label: string, iso: string | null) =>
    [
      label,
      iso && formatTime(iso, session.timezone),
      iso && formatWeekday(iso, session.timezone),
    ] as const;
  const extend = (minutes: number) => {
    const endsAt = minutesLater(session.endsAt ?? '', minutes);
    extendSession.mutate(endsAt, {
      onError,
      onSuccess: () =>
        notify(
          t('voting.control.extended', { time: formatTime(endsAt, session.timezone) }),
          'success',
        ),
    });
  };
  const opened = session.tickets.filter((ticket) => ticket.signedInAt).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-12 gap-y-4">
        <Turnout voted={voted} total={total} />
        {isOnManagePage && (
          <Figures
            figures={[
              [t('voting.control.opened'), opened],
              at(t('voting.details.started'), session.startsAt),
              at(t('voting.plan.closesAt'), session.endsAt),
            ]}
          />
        )}
      </div>
      {canRun && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-between">
            <span className="text-sm text-muted-foreground">{t('voting.control.extend')}</span>
            <div className="flex flex-wrap gap-1">
              {EXTENSIONS.map((minutes) => (
                <Button
                  key={minutes}
                  variant="outline"
                  disabled={extendSession.isPending}
                  onClick={() => extend(minutes)}
                >
                  {t('voting.control.extendBy', { count: minutes })}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:flex-1">
            {voted === total && (
              <Button
                disabled={action.isPending}
                onClick={() => action.mutate('check-early-end', { onError })}
              >
                {t('voting.control.endEarly')}
              </Button>
            )}
            <Button variant="destructive" onClick={() => setStopping(true)}>
              {t('voting.control.stop')}
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={stopping}
        title={t('voting.control.stopTitle')}
        description={t('voting.control.stopText', { remaining: total - voted })}
        confirmLabel={t('voting.control.stop')}
        destructive
        onConfirm={() => action.mutateAsync('stop')}
        onClose={() => setStopping(false)}
      />
    </div>
  );
}
