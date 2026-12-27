import type { VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useExtendSession, useSessionAction } from '../api';
import { sessionRights } from '../permissions';
import { countTurnout } from '../turnout';

const EXTENSIONS = [5, 10, 30] as const;

/** Counts from the current end, so when two people do it at once the vote gets the time only once. */
const minutesLater = (end: string, minutes: number) =>
  new Date(Date.parse(end) + minutes * 60_000).toISOString();

/** For whoever runs an open vote: how many voted, more time, and stopping it. */
export function RunningVote({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const extendSession = useExtendSession(session.id);
  const action = useSessionAction(session.id);
  const [stopping, setStopping] = useState(false);
  const { canRun } = sessionRights(session);
  const { voted, total } = countTurnout(session);
  const signedIn = session.tickets.filter((ticket) => ticket.signedInAt).length;
  const onError = (err: unknown) => notify(errorMessage(err), 'error');

  return (
    <div className="space-y-4">
      <div>
        <p className="text-3xl font-bold text-foreground tabular-nums" aria-live="polite">
          {t('voting.control.turnout', { voted, total })}
        </p>
        <progress
          className="mt-2 h-3 w-full"
          value={voted}
          max={total}
          aria-label={t('voting.control.turnoutLabel')}
        />
        <p className="text-sm text-muted-foreground">
          {t('voting.control.signedIn', { count: signedIn })}
        </p>
      </div>
      {canRun && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{t('voting.control.extend')}</span>
            {EXTENSIONS.map((minutes) => (
              <Button
                key={minutes}
                variant="outline"
                disabled={extendSession.isPending}
                onClick={() =>
                  extendSession.mutate(minutesLater(session.endsAt ?? '', minutes), { onError })
                }
              >
                {t('voting.control.extendBy', { count: minutes })}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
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
        </>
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
