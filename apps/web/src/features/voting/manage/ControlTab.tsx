import {
  MIN_SESSION_DURATION_MINUTES,
  QuorumRule,
  type VotingSessionDto,
  VotingSessionStatus,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SelectField, TextField, toNumberOptions } from '@/components/ui/fields';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { formatDateTime, toLocalInputValue } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { RunningVote } from '../components/RunningVote';
import { canInVote, VotingAction } from '../domain/access';
import { isOver } from '../domain/session';
import { useQuorum, useStartSession, useUpdateSession } from '../queries';
import { Checklist } from './Checklist';
import { PlannedOpening, PlanOpeningRow } from './PlannedOpening';
import { ResultsStep } from './ResultsStep';
import { Step } from './Step';
import { StillToVote } from './StillToVote';

const DURATIONS = [MIN_SESSION_DURATION_MINUTES, 15, 30, 60, 120, 1440, 2880] as const;
const CUSTOM = 'custom';

/** A vote on a form: what it still needs, and the step that comes next. */
export function ControlTab({ session }: { session: VotingSessionDto }) {
  const isBeforeStart = !isOver(session) && session.status !== VotingSessionStatus.OPEN;
  if (isOver(session)) {
    return <ResultsStep session={session} />;
  }
  if (isBeforeStart) {
    return (
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <CurrentStep session={session} />
        <Checklist session={session} />
      </div>
    );
  }
  return (
    <div className="space-y-8">
      <RunningVote session={session} isOnManagePage />
      <StillToVote session={session} />
    </div>
  );
}

function CurrentStep({ session }: { session: VotingSessionDto }) {
  switch (session.status) {
    case VotingSessionStatus.DRAFT:
    case VotingSessionStatus.SCHEDULED:
      return <PublishStep session={session} />;
    default:
      return canInVote(session, VotingAction.Run) ? (
        <StartStep session={session} />
      ) : (
        <WaitingStep session={session} />
      );
  }
}

/** For people who prepare or check a vote that somebody else starts. */
function WaitingStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  return (
    <Step title={t('voting.control.waitingTitle')} description={t('voting.control.waitingText')}>
      <PlannedOpening session={session} />
    </Step>
  );
}

function PublishStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const notifyError = useNotifyError();
  const updateSession = useUpdateSession(session.id);
  const publish = () => updateSession.mutate({ publishedSince: 'now' }, { onError: notifyError });
  return (
    <Step title={t('voting.control.publishTitle')} description={t('voting.control.publishText')}>
      <PlannedOpening session={session} />
      {session.status === VotingSessionStatus.SCHEDULED && session.publishedSince && (
        <Alert variant="info">
          {t('voting.control.scheduled', { time: formatDateTime(session.publishedSince) })}
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        {canInVote(session, VotingAction.SetUp) && (
          <Button disabled={updateSession.isPending} onClick={publish}>
            {t('voting.control.publish')}
          </Button>
        )}
        <PlanOpeningRow session={session} />
      </div>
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
      <div className="max-w-xs">
        <SelectField
          id="voting-duration"
          label={t('voting.control.duration')}
          value={duration}
          onChange={setDuration}
          options={[
            ...toNumberOptions(DURATIONS, (minutes) =>
              minutes < 60
                ? t('voting.control.minutes', { count: minutes })
                : minutes < 1440
                  ? t('voting.control.hours', { count: minutes / 60 })
                  : t('voting.control.days', { count: minutes / 1440 }),
            ),
            { id: CUSTOM, name: t('voting.control.customEnd') },
          ]}
        />
      </div>
      {duration === CUSTOM && (
        <div className="max-w-xs">
          <TextField
            id="voting-end"
            label={t('voting.control.endsAt')}
            hint={t('voting.control.endsAtHint')}
            type="datetime-local"
            value={customEnd}
            onChange={setCustomEnd}
          />
        </div>
      )}
      <div className="flex items-center gap-3">
        <Switch id="voting-email" checked={sendEmail} onCheckedChange={setSendEmail} />
        <Label htmlFor="voting-email">{t('voting.control.sendEmail')}</Label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={!isReady || (duration === CUSTOM && !customEnd)}
          onClick={() => setConfirming(true)}
        >
          {t('voting.control.start')}
        </Button>
        <PlanOpeningRow session={session} />
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('voting.control.startConfirmTitle')}
        description={
          quorum.data?.quorum?.isMet === false
            ? t('voting.quorum.startAnyway')
            : quorum.data?.quorum === null && session.quorumRule !== QuorumRule.NONE
              ? t('voting.quorum.startUnchecked')
              : t('voting.control.startConfirmText')
        }
        confirmLabel={t('voting.control.start')}
        onConfirm={start}
        onClose={() => setConfirming(false)}
      />
    </Step>
  );
}
