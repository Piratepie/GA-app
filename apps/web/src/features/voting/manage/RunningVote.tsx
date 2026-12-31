import type { VotingSessionDto } from '@ga-app/shared';
import { Check, CheckCheck, LogIn, Square, Ticket } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IconFacts } from '@/components/ui/icon-facts';
import { useToast } from '@/components/ui/toast';
import { formatTime } from '@/lib/dates';
import { useNotifyError } from '@/lib/useNotifyError';
import { countTurnout } from '../domain/turnout';
import { useExtendSession, useSessionAction } from '../queries';
import { useVotingAccess } from '../useVotingAccess';

const EXTENSIONS = [5, 10, 30] as const;

const shareOf = (part: number, total: number) =>
  total === 0 ? 0 : Math.floor((part / total) * 100);

/** Counts from the current end, so when two people do it at once the vote gets the time only once. */
const minutesLater = (end: string, minutes: number) =>
  new Date(Date.parse(end) + minutes * 60_000).toISOString();

/** For whoever runs an open vote: how many voted, more time, and stopping it. */
export function RunningVote({
  session,
  children,
}: {
  session: VotingSessionDto;
  /** The seats it is about, below the turnout. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const { notify } = useToast();
  const extendSession = useExtendSession(session.id);
  const action = useSessionAction(session.id);
  const [stopping, setStopping] = useState(false);
  const { canManage } = useVotingAccess();
  const { voted, total } = countTurnout(session);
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
    <div className="space-y-8">
      <div className="space-y-4">
        <TurnoutFacts voted={voted} total={total} opened={opened} />
        {canManage && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <fieldset className="flex flex-wrap items-center gap-2">
              <legend className="sr-only">{t('voting.control.extend')}</legend>
              <span
                aria-hidden="true"
                className="me-1 text-sm text-muted-foreground max-sm:basis-full"
              >
                {t('voting.control.extend')}
              </span>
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
            </fieldset>
            <div className="flex flex-wrap gap-2">
              {total > 0 && voted === total && (
                <Button
                  disabled={action.isPending}
                  onClick={() => action.mutate('check-early-end', { onError })}
                >
                  {t('voting.control.endEarly')}
                  <CheckCheck className="size-4" aria-hidden="true" />
                </Button>
              )}
              <Button variant="destructive" onClick={() => setStopping(true)}>
                {t('voting.control.stop')}
                <Square className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>
      {children}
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

/** How many seats opened the ballot and voted, below a thin bar that fills up. */
function TurnoutFacts({ voted, total, opened }: { voted: number; total: number; opened: number }) {
  const { t } = useTranslation();
  const share = (part: number) => `${part} (${shareOf(part, total)}%)`;
  return (
    <div className="space-y-5">
      <div aria-hidden="true" className="h-1 bg-track">
        <div
          className="h-full bg-primary transition-[width]"
          style={{ width: `${shareOf(voted, total)}%` }}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {t('voting.control.turnout', { voted, total })}
      </p>
      <IconFacts
        facts={[
          [Ticket, t('voting.voters.title'), total],
          [LogIn, t('voting.control.startedVoting'), share(opened)],
          [Check, t('voting.ticketStatus.VOTED'), share(voted)],
        ]}
      />
    </div>
  );
}
