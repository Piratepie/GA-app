import {
  evaluateQuorum,
  type VotingSessionDto,
  VotingSessionStatus,
  type VotingTicketDto,
} from '@ga-app/shared';
import { QrCode } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Input } from '@/components/ui/input';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Segments } from '@/components/ui/segments';
import { Skeleton } from '@/components/ui/skeleton';
import { useCallingOrder } from '@/features/starting-organisation';
import { formatTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { QuorumNotice } from '../components/QuorumNotice';
import { ResultsView } from '../components/ResultsView';
import { Turnout } from '../components/Turnout';
import { canInVote, VotingAction } from '../domain/access';
import { holderName } from '../domain/seats';
import {
  usePublishRollCall,
  useRollCallQr,
  useSetPresence,
  useUpdateSession,
  useVotingResults,
} from '../queries';
import { CheckInCode } from './CheckInCode';

export function AttendanceTab({ session }: { session: VotingSessionDto }) {
  if (session.resultsPublished) return <PublishedAttendance id={session.id} />;
  if (session.status !== VotingSessionStatus.READY) return <NotOpenYet session={session} />;
  return <LiveAttendance session={session} />;
}

/** Nobody can check in before the roll call is published. */
function NotOpenYet({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const updateSession = useUpdateSession(session.id);
  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-foreground">{t('voting.rollCall.publishFirst')}</p>
      {!session.eventId && <Alert variant="warning">{t('voting.rollCall.noEvent')}</Alert>}
      {canInVote(session, VotingAction.SetUp) && (
        <Button
          disabled={updateSession.isPending}
          onClick={() => updateSession.mutate({ publishedSince: 'now' }, { onError })}
        >
          {t('voting.control.publish')}
        </Button>
      )}
    </div>
  );
}

function PublishedAttendance({ id }: { id: string }) {
  const results = useVotingResults(id, true);
  if (!results.data) return <NotLoaded error={results.error} className="h-48" />;
  return <ResultsView results={results.data} />;
}

function LiveAttendance({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const setPresence = useSetPresence(session.id);
  const publishRollCall = usePublishRollCall(session.id);
  const [publishing, setPublishing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'absent' | 'present'>('all');
  const { seats, notice } = useCallingOrder(session);
  const canCheckIn = canInVote(session, VotingAction.CheckIn);
  const present = session.tickets.filter((ticket) => ticket.presentAt).length;

  const isHere = (ticket: VotingTicketDto) => ticket.presentAt !== null;
  const query = search.trim().toLowerCase();
  const shown = seats.filter(
    (ticket) =>
      (filter === 'all' || isHere(ticket) === (filter === 'present')) &&
      [ticket.label, holderName(ticket)].join(' ').toLowerCase().includes(query),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Turnout
          voted={present}
          total={session.tickets.length}
          counted={{
            label: t('voting.tabs.attendance'),
            text: t('voting.rollCall.presentCount', { present, total: session.tickets.length }),
          }}
        >
          <QuorumNotice
            quorum={{
              rule: session.quorumRule,
              ...evaluateQuorum(
                session.quorumRule,
                session.tickets.map((ticket) => ({
                  weight: ticket.weight,
                  isPresent: isHere(ticket),
                })),
              ),
            }}
          />
        </Turnout>
        <div className="flex flex-wrap gap-2">
          {canCheckIn && (
            <DetailDialog
              title={t('voting.rollCall.code')}
              description={t('voting.rollCall.codeText')}
              label={
                <>
                  <QrCode className="size-4" aria-hidden="true" />
                  {t('voting.rollCall.code')}
                </>
              }
            >
              <LiveCode sessionId={session.id} />
            </DetailDialog>
          )}
          {canInVote(session, VotingAction.Publish) && (
            <Button onClick={() => setPublishing(true)}>{t('voting.rollCall.publish')}</Button>
          )}
        </div>
      </div>
      {!session.eventId && <Alert variant="warning">{t('voting.rollCall.noEvent')}</Alert>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Input
          type="search"
          aria-label={t('voting.voters.search')}
          placeholder={t('voting.voters.search')}
          className="w-full sm:w-64"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Segments
          label={t('voting.voters.filter')}
          value={filter}
          options={[
            { id: 'all', label: t('voting.voters.filters.all'), count: seats.length },
            { id: 'absent', label: t('voting.rollCall.notHere'), count: seats.length - present },
            { id: 'present', label: t('voting.rollCall.present'), count: present },
          ]}
          onChange={setFilter}
        />
      </div>
      {notice}
      {shown.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('common.noResults')}</p>
      )}
      <ul className="gap-x-12 lg:columns-2 empty:hidden">
        {shown.map((ticket) => (
          <SeatCheck
            key={ticket.id}
            ticket={ticket}
            canCheckIn={canCheckIn}
            onChange={(present) =>
              setPresence.mutate({ ticketId: ticket.id, present }, { onError })
            }
          />
        ))}
      </ul>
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

function SeatCheck({
  ticket,
  canCheckIn,
  onChange,
}: {
  ticket: VotingTicketDto;
  canCheckIn: boolean;
  onChange: (present: boolean) => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <li className="break-inside-avoid">
      <label className="-mx-3 flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-3 py-1.5 text-sm hover:bg-workspace">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-primary"
          checked={ticket.presentAt !== null}
          disabled={!canCheckIn}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className="block font-semibold">{ticket.label}</span>
          <span className="block text-muted-foreground">
            {holderName(ticket) ??
              t(ticket.isGuest ? 'voting.voters.guestSeat' : 'voting.voters.noHolder')}
          </span>
        </span>
        {ticket.presentAt && (
          <span className="text-muted-foreground tabular-nums">
            {formatTime(ticket.presentAt, config.timezone)}
          </span>
        )}
      </label>
    </li>
  );
}

/** Only for the delegates, so it stays out of the way of who ticks the seats. */
function LiveCode({ sessionId }: { sessionId: string }) {
  const { t } = useTranslation();
  const qr = useRollCallQr(sessionId);

  return (
    <div className="space-y-4 text-center">
      {qr.data ? (
        <CheckInCode qr={qr.data} isSmall />
      ) : (
        !qr.error && <Skeleton className="aspect-square w-full" />
      )}
      <ErrorAlert error={qr.error} />
      <Link to={`/voting/${sessionId}/projector`} className={buttonVariants()}>
        {t('common.showOnProjector')}
      </Link>
    </div>
  );
}
