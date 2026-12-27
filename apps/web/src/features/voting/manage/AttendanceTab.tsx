import { evaluateQuorum, ROLL_CALL_QR_WINDOW_SECONDS, type VotingSessionDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useCallingOrder } from '@/features/starting-organisation';
import { useErrorMessage } from '@/lib/useErrorMessage';
import {
  usePublishRollCall,
  useRollCallQr,
  useSetPresence,
  useUpdateSession,
  useVotingResults,
} from '../api';
import { QuorumNotice } from '../components/QuorumNotice';
import { ResultsView } from '../components/ResultsView';
import { sessionRights } from '../permissions';
import { CheckInCode } from './CheckInCode';

export function AttendanceTab({ session }: { session: VotingSessionDto }) {
  return session.resultsPublished ? (
    <PublishedAttendance id={session.id} />
  ) : (
    <LiveAttendance session={session} />
  );
}

function PublishedAttendance({ id }: { id: string }) {
  const results = useVotingResults(id, true);
  if (!results.data) return <NotLoaded error={results.error} className="h-48" />;
  return <ResultsView results={results.data} />;
}

function LiveAttendance({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const setPresence = useSetPresence(session.id);
  const publishRollCall = usePublishRollCall(session.id);
  const updateSession = useUpdateSession(session.id);
  const [publishing, setPublishing] = useState(false);
  const { seats, notice } = useCallingOrder(session);
  const { canSetUp, canCheckIn, canPublish } = sessionRights(session);
  const present = session.tickets.filter((ticket) => ticket.presentAt).length;
  const onError = (err: unknown) => notify(errorMessage(err), 'error');

  if (session.status !== 'READY') {
    return (
      <Card className="space-y-4 p-5">
        <p className="text-sm text-foreground">{t('voting.rollCall.publishFirst')}</p>
        {!session.eventId && <Alert variant="warning">{t('voting.rollCall.noEvent')}</Alert>}
        {canSetUp && (
          <Button
            disabled={updateSession.isPending}
            onClick={() => updateSession.mutate({ publishedSince: 'now' }, { onError })}
          >
            {t('voting.control.publish')}
          </Button>
        )}
      </Card>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {canCheckIn && <QrCard sessionId={session.id} />}
      <Card className="space-y-3 p-5">
        <p className="text-2xl font-bold text-foreground tabular-nums" aria-live="polite">
          {t('voting.rollCall.presentCount', { present, total: session.tickets.length })}
        </p>
        <QuorumNotice
          quorum={{
            rule: session.quorumRule,
            ...evaluateQuorum(
              session.quorumRule,
              session.tickets.map(({ weight, presentAt }) => ({
                weight,
                isPresent: presentAt !== null,
              })),
            ),
          }}
        />
        {!session.eventId && <Alert variant="warning">{t('voting.rollCall.noEvent')}</Alert>}
        {notice}
        <ul className="max-h-[28rem] overflow-y-auto">
          {seats.map((ticket) => (
            <li key={ticket.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-primary"
                  checked={ticket.presentAt !== null}
                  disabled={!canCheckIn}
                  onChange={(event) =>
                    setPresence.mutate(
                      { ticketId: ticket.id, present: event.target.checked },
                      { onError },
                    )
                  }
                />
                <span className="min-w-0 break-words">{ticket.label}</span>
              </label>
            </li>
          ))}
        </ul>
        {canPublish && (
          <Button onClick={() => setPublishing(true)}>{t('voting.rollCall.publish')}</Button>
        )}
      </Card>
      <ConfirmDialog
        open={publishing}
        title={t('voting.rollCall.publishTitle')}
        description={t('voting.rollCall.publishText')}
        confirmLabel={t('voting.rollCall.publish')}
        onConfirm={() => publishRollCall.mutateAsync()}
        onClose={() => setPublishing(false)}
      />
    </div>
  );
}

function QrCard({ sessionId }: { sessionId: string }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const qr = useRollCallQr(sessionId);

  return (
    <Card className="space-y-3 p-5">
      {qr.data ? (
        <CheckInCode qr={qr.data} />
      ) : (
        !qr.error && <Skeleton className="aspect-square w-full" />
      )}
      <p className="text-center text-sm">
        {t('voting.rollCall.qrHint', { seconds: ROLL_CALL_QR_WINDOW_SECONDS })}
      </p>
      {qr.error && <Alert variant="error">{errorMessage(qr.error)}</Alert>}
      <Link
        to={`/voting/${sessionId}/projector`}
        className={buttonVariants({ variant: 'outline' })}
      >
        {t('common.showOnProjector')}
      </Link>
    </Card>
  );
}
