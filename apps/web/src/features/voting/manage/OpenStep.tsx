import {
  MIN_SESSION_DURATION_MINUTES,
  QuorumRule,
  type VotingSessionDto,
  VotingSessionStatus,
  VotingSessionType,
} from '@ga-app/shared';
import { Check, Play, ThumbsDown, ThumbsUp, TriangleAlert, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SelectField, SwitchField, TextField, toNumberOptions } from '@/components/ui/fields';
import { cn } from '@/lib/cn';
import { formatDateTime, toLocalInputValue } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { checksOf } from '../domain/checks';
import { isOnForm, isPublished } from '../domain/session';
import { useQuorum, useStartSession, useUpdateSession } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { CurrentQuorum } from './CurrentQuorum';
import { PlannedOpening, PlanOpeningButton } from './PlannedOpening';

const DURATIONS = [MIN_SESSION_DURATION_MINUTES, 15, 30, 60, 120, 1440, 2880] as const;
const CUSTOM = 'custom';

/** Before a vote opens: the checklist, and the button that opens it. */
export function OpenStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const checks = checksOf(session);
  const isReady = checks.every(({ state }) => state !== 'missing');
  const isRollCall = session.type === VotingSessionType.ROLL_CALL;
  const Thumb = isReady ? ThumbsUp : ThumbsDown;

  const step = (
    <section className="space-y-2">
      <h2 className="flex items-center gap-4 text-lg font-semibold">
        <Thumb
          className={cn('size-8 shrink-0 stroke-[1.5]', isReady ? 'text-success' : 'text-danger')}
          aria-hidden="true"
        />
        {t(isReady ? 'voting.open.ready' : 'voting.open.notReady')}
      </h2>
      <ul className="ps-1.5">
        {checks.map(({ id, state, count }) => (
          <CheckLine key={id} state={state}>
            {state === 'done' ? (
              t(`voting.open.${id}.done`, { count })
            ) : (
              <Link
                to={`?tab=${id === 'questions' ? 'questions' : 'voters'}`}
                replace
                className="flex min-h-11 items-center underline underline-offset-4 sm:pointer-fine:min-h-6"
              >
                {t(`voting.open.${id}.${state}`, { count })}
              </Link>
            )}
          </CheckLine>
        ))}
        {isRollCall && !session.eventId && (
          <CheckLine state="open">{t('voting.rollCall.noEvent')}</CheckLine>
        )}
        {!isRollCall && (
          <li className="py-2 empty:hidden">
            <CurrentQuorum session={session} />
          </li>
        )}
      </ul>
      <PlannedOpening session={session} isReady={isReady} />
    </section>
  );
  return (
    <div className="space-y-6">
      {step}
      {canManage && isReady && isOnForm(session) && <OpenForm session={session} />}
      {canManage && isReady && !isOnForm(session) && <OpenInRoom session={session} />}
      {canManage && !isReady && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-center">
          {isOnForm(session) && <PlanOpeningButton session={session} />}
          <ShowButton session={session} />
        </div>
      )}
    </div>
  );
}

const CHECK_STYLES = {
  done: { icon: Check, colour: 'text-success' },
  open: { icon: TriangleAlert, colour: 'text-warning-text' },
  missing: { icon: X, colour: 'text-danger' },
};

function CheckLine({ state, children }: { state: keyof typeof CHECK_STYLES; children: ReactNode }) {
  const { icon: Icon, colour } = CHECK_STYLES[state];
  return (
    <li className="flex items-center gap-5 py-2">
      <Icon className={cn('size-5 shrink-0', colour)} aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** A roll call and a show of hands go on until somebody publishes them. */
function OpenInRoom({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const start = useStartSession(session.id);
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 text-center">
      <Button
        disabled={start.isPending}
        onClick={() => start.mutate({ sendOpenEmail: false }, { onError })}
      >
        {t(`voting.open.start.${session.type}`)}
        <Play className="size-4" aria-hidden="true" />
      </Button>
      <ShowButton session={session} />
    </div>
  );
}

function OpenForm({ session }: { session: VotingSessionDto }) {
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

  const start = () =>
    startSession.mutateAsync({
      ...(duration === CUSTOM
        ? { endsAt: new Date(customEnd).toISOString() }
        : { minutes: Number(duration) }),
      timezone: config.timezone,
      sendOpenEmail: sendEmail,
    });

  return (
    <div className="space-y-6">
      <div className="grid items-end gap-x-6 gap-y-4 sm:grid-cols-2">
        <div>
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
          <div>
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
        <SwitchField
          id="voting-email"
          label={t('voting.control.sendEmail')}
          checked={sendEmail}
          onCheckedChange={setSendEmail}
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 text-center">
        <Button disabled={duration === CUSTOM && !customEnd} onClick={() => setConfirming(true)}>
          {t('voting.control.start')}
          <Play className="size-4" aria-hidden="true" />
        </Button>
        <PlanOpeningButton session={session} />
        <ShowButton session={session} />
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
    </div>
  );
}

/** Lets members read a draft before it opens. Opening it shows it to them anyway. */
function ShowButton({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const update = useUpdateSession(session.id);
  if (isPublished(session)) return null;
  return (
    <>
      <Button
        variant="outline"
        disabled={update.isPending}
        onClick={() => update.mutate({ publishedSince: 'now' }, { onError })}
      >
        {t('voting.control.publish')}
      </Button>
      <p className="basis-full text-sm text-muted-foreground">
        {session.status === VotingSessionStatus.SCHEDULED && session.publishedSince
          ? t('voting.control.scheduled', { time: formatDateTime(session.publishedSince) })
          : t('voting.control.draft')}
      </p>
    </>
  );
}
