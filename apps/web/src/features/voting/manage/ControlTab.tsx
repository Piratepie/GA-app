import { MIN_SESSION_DURATION_MINUTES, type VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { formatDateTime, toLocalInputValue } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import {
  useExtendSession,
  useQuorum,
  useSessionAction,
  useStartSession,
  useUpdateSession,
} from '../api';
import { sessionRights } from '../permissions';
import { CurrentQuorum } from './CurrentQuorum';
import { PlannedOpening, PlanOpeningRow } from './PlannedOpening';
import { ResultsStep } from './ResultsStep';
import { Step } from './Step';

const DURATIONS = [MIN_SESSION_DURATION_MINUTES, 15, 30, 60, 120, 1440, 2880] as const;
const EXTENSIONS = [5, 10, 30] as const;
const CUSTOM = 'custom';

/** Counts from the current end, so when two people do it at once the vote gets the time only once. */
const minutesLater = (end: string, minutes: number) =>
  new Date(Date.parse(end) + minutes * 60_000).toISOString();

/** Runs a form-based session from publishing to results: shows only the step that comes next. */
export function ControlTab({ session }: { session: VotingSessionDto }) {
  switch (session.status) {
    case 'DRAFT':
    case 'SCHEDULED':
      return <PublishStep session={session} />;
    case 'READY':
      return sessionRights(session).canRun ? (
        <StartStep session={session} />
      ) : (
        <WaitingStep session={session} />
      );
    case 'OPEN':
      return <RunningStep session={session} />;
    default:
      return <ResultsStep session={session} />;
  }
}

function SetupChecklist({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const missingHolders = session.tickets.filter(
    (ticket) => !ticket.isGuest && !ticket.holderUserId,
  ).length;
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
      <li>{t('voting.control.ballotCount', { count: session.ballots.length })}</li>
      <li>{t('voting.control.seatCount', { count: session.tickets.length })}</li>
      {missingHolders > 0 && (
        <li>{t('voting.control.missingHolders', { count: missingHolders })}</li>
      )}
    </ul>
  );
}

/** For people who prepare or check a vote that somebody else starts. */
function WaitingStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  return (
    <Step title={t('voting.control.waitingTitle')} description={t('voting.control.waitingText')}>
      <PlannedOpening session={session} />
      <SetupChecklist session={session} />
      <CurrentQuorum session={session} />
    </Step>
  );
}

function PublishStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const updateSession = useUpdateSession(session.id);
  const publish = () =>
    updateSession.mutate(
      { publishedSince: 'now' },
      { onError: (err) => notify(errorMessage(err), 'error') },
    );
  return (
    <Step title={t('voting.control.publishTitle')} description={t('voting.control.publishText')}>
      <PlannedOpening session={session} />
      <SetupChecklist session={session} />
      {session.status === 'SCHEDULED' && session.publishedSince && (
        <Alert variant="info">
          {t('voting.control.scheduled', { time: formatDateTime(session.publishedSince) })}
        </Alert>
      )}
      {sessionRights(session).canSetUp && (
        <Button disabled={updateSession.isPending} onClick={publish}>
          {t('voting.control.publish')}
        </Button>
      )}
      <PlanOpeningRow session={session} />
    </Step>
  );
}

function StartStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const startSession = useStartSession(session.id);
  const quorum = useQuorum(session.id);
  const [duration, setDuration] = useState<string>('30');
  const [customEnd, setCustomEnd] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 60 * 60_000)),
  );
  const [sendEmail, setSendEmail] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const isReady = session.ballots.length > 0 && session.tickets.length > 0;

  const start = () =>
    startSession.mutateAsync({
      ...(duration === CUSTOM
        ? { endsAt: new Date(customEnd).toISOString() }
        : { minutes: Number(duration) }),
      timezone: config.timezone,
      sendOpenEmail: sendEmail,
    });

  return (
    <Step title={t('voting.control.startTitle')} description={t('voting.control.startText')}>
      <PlannedOpening session={session} />
      <SetupChecklist session={session} />
      <CurrentQuorum session={session} />
      <div className="max-w-xs">
        <Field id="voting-duration" label={t('voting.control.duration')}>
          <Select
            id="voting-duration"
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
          >
            {DURATIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes < 60
                  ? t('voting.control.minutes', { count: minutes })
                  : minutes < 1440
                    ? t('voting.control.hours', { count: minutes / 60 })
                    : t('voting.control.days', { count: minutes / 1440 })}
              </option>
            ))}
            <option value={CUSTOM}>{t('voting.control.customEnd')}</option>
          </Select>
        </Field>
      </div>
      {duration === CUSTOM && (
        <div className="max-w-xs">
          <Field
            id="voting-end"
            label={t('voting.control.endsAt')}
            hint={t('voting.control.endsAtHint')}
          >
            <Input
              id="voting-end"
              type="datetime-local"
              value={customEnd}
              onChange={(event) => setCustomEnd(event.target.value)}
            />
          </Field>
        </div>
      )}
      <div className="flex items-center gap-3">
        <Switch id="voting-email" checked={sendEmail} onCheckedChange={setSendEmail} />
        <Label htmlFor="voting-email">{t('voting.control.sendEmail')}</Label>
      </div>
      <Button
        disabled={!isReady || (duration === CUSTOM && !customEnd)}
        onClick={() => setConfirming(true)}
      >
        {t('voting.control.start')}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={t('voting.control.startConfirmTitle')}
        description={
          quorum.data?.quorum?.isMet === false
            ? t('voting.quorum.startAnyway')
            : quorum.data?.quorum === null && session.quorumRule !== 'NONE'
              ? t('voting.quorum.startUnchecked')
              : t('voting.control.startConfirmText')
        }
        confirmLabel={t('voting.control.start')}
        onConfirm={start}
        onClose={() => setConfirming(false)}
      />
      <PlanOpeningRow session={session} />
    </Step>
  );
}

function RunningStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const extendSession = useExtendSession(session.id);
  const action = useSessionAction(session.id);
  const [stopping, setStopping] = useState(false);
  const { canRun } = sessionRights(session);
  const voted = session.tickets.filter((ticket) => ticket.votedAt).length;
  const signedIn = session.tickets.filter((ticket) => ticket.signedInAt).length;
  const total = session.tickets.length;
  const onError = (err: unknown) => notify(errorMessage(err), 'error');

  return (
    <Step
      title={t('voting.control.runningTitle')}
      description={
        session.endsAt
          ? t('voting.closesAt', { time: formatDateTime(session.endsAt, session.timezone) })
          : ''
      }
    >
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
    </Step>
  );
}
