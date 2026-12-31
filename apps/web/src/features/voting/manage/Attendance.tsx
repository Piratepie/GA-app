import { evaluateQuorum, type VotingSessionDto, type VotingTicketDto } from '@ga-app/shared';
import { Megaphone, QrCode } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ListSearch } from '@/components/ListSearch';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { useCallingOrder } from '@/features/starting-organisation';
import { formatTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useNotifyError } from '@/lib/useNotifyError';
import { HolderName } from '../components/HolderName';
import { QuorumNotice } from '../components/QuorumNotice';
import { Turnout } from '../components/Turnout';
import { matchesSearch } from '../domain/seats';
import { usePublishRollCall, useRollCallQr, useSetPresence } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { CheckInCode } from './CheckInCode';

/** An open roll call: who is here, and the code for delegates who check in by themselves. */
export function Attendance({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const onError = useNotifyError();
  const setPresence = useSetPresence(session.id);
  const publishRollCall = usePublishRollCall(session.id);
  const [publishing, setPublishing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'absent' | 'present'>('all');
  const { seats, notice } = useCallingOrder(session);
  const { canManage } = useVotingAccess();
  const present = session.tickets.filter((ticket) => ticket.presentAt).length;

  const isHere = (ticket: VotingTicketDto) => ticket.presentAt !== null;
  const shown = seats.filter(
    (ticket) =>
      (filter === 'all' || isHere(ticket) === (filter === 'present')) &&
      matchesSearch(ticket, search),
  );

  return (
    <div className="space-y-6">
      <Turnout
        voted={present}
        total={session.tickets.length}
        counted={{
          label: t('voting.rollCall.attendance'),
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
      {canManage && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setPublishing(true)}>
            {t('voting.rollCall.publish')}
            <Megaphone className="size-4" aria-hidden="true" />
          </Button>
          <DetailDialog
            title={t('voting.rollCall.code')}
            description={t('voting.rollCall.codeText')}
            label={
              <>
                {t('voting.rollCall.code')}
                <QrCode className="size-4" aria-hidden="true" />
              </>
            }
          >
            <LiveCode sessionId={session.id} />
          </DetailDialog>
        </div>
      )}
      {!session.eventId && <Alert variant="warning">{t('voting.rollCall.noEvent')}</Alert>}
      <ListSearch
        label={t('voting.voters.search')}
        filterLabel={t('voting.voters.filter')}
        search={search}
        onSearch={setSearch}
        filter={filter}
        filters={[
          { id: 'all', label: t('voting.voters.filters.all'), count: seats.length },
          { id: 'absent', label: t('voting.rollCall.notHere'), count: seats.length - present },
          { id: 'present', label: t('voting.rollCall.present'), count: present },
        ]}
        onFilter={setFilter}
      />
      {notice}
      {shown.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('common.noResults')}</p>
      )}
      <ul className="border-t border-border gap-x-12 lg:columns-2 empty:hidden">
        {shown.map((ticket) => (
          <SeatCheck
            key={ticket.id}
            ticket={ticket}
            canCheckIn={canManage}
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
  const { config } = usePublicConfig();
  return (
    <li className="break-inside-avoid border-b border-border">
      <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2 text-sm hover:bg-surface">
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
            <HolderName ticket={ticket} />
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
