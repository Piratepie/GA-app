import type { SeatListDto, VotingSessionDto, VotingTicketDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProxyBadge } from '@/components/ProxyBadge';
import { ActionBar } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { formatShare } from '@/lib/formatShare';
import { holderName, lacksHolder } from '../domain/seats';
import { isOnForm, isOver } from '../domain/session';
import { useRemoveVoter } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { GuestCodeDialog, HistoryDialog, ReassignDialog } from './SeatDialogs';
import { TicketStatus } from './TicketStatus';

/**
 * Whether there is something to say about each seat: who voted or, before that, who cannot vote. A
 * roll call and a show of hands have no ballots that somebody opens or sends.
 */
export const hasStatus = (session: VotingSessionDto) =>
  isOnForm(session) &&
  (session.startsAt !== null || session.tickets.some((ticket) => ticket.blockedBy));

type SeatDialog = 'reassign' | 'history' | 'guest-code' | 'remove';

export function SeatRow({
  list,
  session,
  seat,
  totalWeight,
  proxyHolder,
  canRemove,
}: {
  list: SeatListDto;
  session?: VotingSessionDto;
  seat: VotingTicketDto;
  /** Of the whole list. */
  totalWeight: number;
  /** The organisation or person with a confirmed proxy for this seat. */
  proxyHolder: string | undefined;
  canRemove: boolean;
}) {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const [dialog, setDialog] = useState<SeatDialog | null>(null);
  const showsStatus = session !== undefined && hasStatus(session);
  const status = <TicketStatus ticket={seat} isOpened={Boolean(session?.startsAt)} />;
  const canChangeHolder = canManage && !seat.votedAt && !(session && isOver(session));
  // A link is for one vote. In a vote of an event, the seat is there once it opened.
  const canInvite =
    session !== undefined && isOnForm(session) && (!list.isOfEvent || session.startsAt !== null);

  return (
    <tr className="transition-colors hover:bg-surface">
      <th
        scope="row"
        className="text-start hyphens-auto break-words max-sm:w-2/5 max-sm:wrap-anywhere"
      >
        {seat.label}
        {list.isWeighted && (
          <span className="block font-normal text-muted-foreground sm:hidden">
            {formatShare(seat.weight, totalWeight)}
          </span>
        )}
      </th>
      <td className="wrap-anywhere">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <SeatHolder
            ticket={seat}
            canChange={canChangeHolder}
            onChange={() => setDialog('reassign')}
          />
          {proxyHolder && (
            <ProxyBadge holder={proxyHolder === holderName(seat) ? undefined : proxyHolder} />
          )}
        </div>
        {/* A phone has no room for a column of its own. */}
        {showsStatus && <div className="sm:hidden">{status}</div>}
      </td>
      {list.isWeighted && (
        <td className="text-end tabular-nums max-sm:hidden">
          {formatShare(seat.weight, totalWeight)}
        </td>
      )}
      {showsStatus && <td className="max-sm:hidden">{status}</td>}
      <td className="w-px whitespace-nowrap">
        <ActionBar
          isInRow
          label={seat.label}
          more={[
            canInvite &&
              seat.isGuest &&
              canChangeHolder && {
                label: t('voting.voters.guestCode'),
                onSelect: () => setDialog('guest-code'),
              },
            { label: t('voting.voters.history'), onSelect: () => setDialog('history') },
            canRemove && {
              label: t('voting.voters.remove'),
              onSelect: () => setDialog('remove'),
              isDestructive: true,
            },
          ]}
        />
        <SeatDialogs
          listId={list.id}
          sessionId={session?.id}
          seat={seat}
          dialog={dialog}
          onClose={() => setDialog(null)}
        />
      </td>
    </tr>
  );
}

/** Who votes with this seat, and the way to give it to somebody else. */
function SeatHolder({
  ticket,
  canChange,
  onChange,
}: {
  ticket: VotingTicketDto;
  canChange: boolean;
  onChange: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-x-1 sm:flex-wrap">
      <span className="min-w-0">
        {ticket.isGuest ? t('voting.voters.guestSeat') : holderName(ticket)}
        {ticket.holderUserId && ticket.holderName && (
          <span className="text-muted-foreground max-sm:hidden"> ({ticket.holderUserId})</span>
        )}
      </span>
      {canChange && !lacksHolder(ticket) && (
        <EditButton name={ticket.label} label={t('voting.voters.reassign')} onClick={onChange} />
      )}
      {lacksHolder(ticket) &&
        (canChange ? (
          <Button size="sm" variant="outline" className="-ms-2.5 wrap-anywhere" onClick={onChange}>
            {t('voting.voters.assign')}
            <span className="sr-only">: {ticket.label}</span>
          </Button>
        ) : (
          <Badge variant="warning">{t('voting.voters.noHolder')}</Badge>
        ))}
    </div>
  );
}

function SeatDialogs({
  listId,
  sessionId,
  seat,
  dialog,
  onClose,
}: {
  listId: string;
  sessionId: string | undefined;
  seat: VotingTicketDto;
  dialog: SeatDialog | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const removeVoter = useRemoveVoter(listId);
  return (
    <>
      {dialog === 'reassign' && <ReassignDialog listId={listId} ticket={seat} onClose={onClose} />}
      {dialog === 'history' && <HistoryDialog listId={listId} ticket={seat} onClose={onClose} />}
      {dialog === 'guest-code' && sessionId && (
        <GuestCodeDialog sessionId={sessionId} ticket={seat} onClose={onClose} />
      )}
      <ConfirmDialog
        open={dialog === 'remove'}
        title={t('voting.voters.removeTitle')}
        description={t('voting.voters.removeText', { seat: seat.label })}
        confirmLabel={t('voting.voters.remove')}
        destructive
        onConfirm={() => removeVoter.mutateAsync(seat.id)}
        onClose={onClose}
      />
    </>
  );
}
