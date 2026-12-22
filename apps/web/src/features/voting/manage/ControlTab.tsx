import { MIN_SESSION_DURATION_MINUTES, type VotingSessionDto } from '@ga-app/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { formatDateTime, toLocalInputValue } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import {
  useExtendSession,
  useSessionAction,
  useStartSession,
  useUpdateSession,
  useVotingResults,
} from '../api';
import { ResultsView } from '../components/ResultsView';

const DURATIONS = [MIN_SESSION_DURATION_MINUTES, 15, 30, 60, 120, 1440, 2880] as const;
const EXTENSIONS = [5, 10, 30] as const;
const CUSTOM = 'custom';

const minutesFrom = (start: number, minutes: number) =>
  new Date(start + minutes * 60_000).toISOString();

/** Runs a form-based session from publishing to results: shows only the step that comes next. */
export function ControlTab({ session }: { session: VotingSessionDto }) {
  switch (session.status) {
    case 'DRAFT':
    case 'SCHEDULED':
      return <PublishStep session={session} />;
    case 'READY':
      return <StartStep session={session} />;
    case 'OPEN':
      return <RunningStep session={session} />;
    default:
      return <ResultsStep session={session} />;
  }
}

function Step({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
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

function PublishStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const updateSession = useUpdateSession(session.id);
  const publish = () =>
    updateSession.mutate(
      { publishedSince: new Date().toISOString() },
      { onError: (err) => notify(errorMessage(err), 'error') },
    );
  return (
    <Step title={t('voting.control.publishTitle')} description={t('voting.control.publishText')}>
      <SetupChecklist session={session} />
      {session.status === 'SCHEDULED' && session.publishedSince && (
        <Alert variant="info">
          {t('voting.control.scheduled', { time: formatDateTime(session.publishedSince) })}
        </Alert>
      )}
      <Button disabled={updateSession.isPending} onClick={publish}>
        {t('voting.control.publish')}
      </Button>
    </Step>
  );
}

function StartStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const startSession = useStartSession(session.id);
  const [duration, setDuration] = useState<string>('30');
  const [customEnd, setCustomEnd] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 60 * 60_000)),
  );
  const [sendEmail, setSendEmail] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const isReady = session.ballots.length > 0 && session.tickets.length > 0;

  const start = () =>
    startSession.mutateAsync({
      endsAt:
        duration === CUSTOM
          ? new Date(customEnd).toISOString()
          : minutesFrom(Date.now(), Number(duration)),
      timezone: config.timezone,
      sendOpenEmail: sendEmail,
    });

  return (
    <Step title={t('voting.control.startTitle')} description={t('voting.control.startText')}>
      <SetupChecklist session={session} />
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
        description={t('voting.control.startConfirmText')}
        confirmLabel={t('voting.control.start')}
        onConfirm={start}
        onClose={() => setConfirming(false)}
      />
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
          className="mt-2 h-3 w-full accent-primary"
          value={voted}
          max={total}
          aria-label={t('voting.control.turnoutLabel')}
        />
        <p className="text-sm text-muted-foreground">
          {t('voting.control.signedIn', { count: signedIn })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{t('voting.control.extend')}</span>
        {EXTENSIONS.map((minutes) => (
          <Button
            key={minutes}
            variant="outline"
            disabled={extendSession.isPending}
            onClick={() =>
              extendSession.mutate(minutesFrom(Date.parse(session.endsAt ?? ''), minutes), {
                onError,
              })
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

function ResultsStep({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const results = useVotingResults(session.id, true);
  const action = useSessionAction(session.id);
  const [publishing, setPublishing] = useState(false);

  return (
    <div className="space-y-4">
      {session.resultsPublished ? (
        <Alert variant="success">{t('voting.control.published')}</Alert>
      ) : (
        <Step title={t('voting.control.reviewTitle')} description={t('voting.control.reviewText')}>
          <Button onClick={() => setPublishing(true)}>{t('voting.control.publishResults')}</Button>
        </Step>
      )}
      {results.isLoading && <Skeleton className="h-48 w-full" />}
      {results.error && <Alert variant="error">{errorMessage(results.error)}</Alert>}
      {results.data && <ResultsView results={results.data} />}
      <ConfirmDialog
        open={publishing}
        title={t('voting.control.publishResultsTitle')}
        description={t('voting.control.publishResultsText')}
        confirmLabel={t('voting.control.publishResults')}
        onConfirm={() => action.mutateAsync('publish-results')}
        onClose={() => setPublishing(false)}
      />
    </div>
  );
}
