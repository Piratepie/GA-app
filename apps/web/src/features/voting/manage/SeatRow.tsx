import { type VotingSessionDto, VotingSessionType, type VotingTicketDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { canInVote, VotingAction } from '../domain/access';
import { holderName, lacksHolder } from '../domain/seats';
import { isOver } from '../domain/session';
import { useRemoveVoter } from '../queries';
import { GuestCodeDialog, HistoryDialog, ReassignDialog } from './SeatDialogs';
import { TicketStatus } from './TicketStatus';

/** A roll call and a show of hands have no ballots that somebody opens or sends. */
export const hasStatus = (session: VotingSessionDto) =>
  session.startsAt !== null &&
  (session.type === VotingSessionType.FORM_PUBLIC ||
    session.type === VotingSessionType.FORM_SECRET);

type SeatDialog = 'reassign' | 'history' | 'guest-code' | 'remove';

export function SeatRow({
  session,
  ticket,
  isLocked,
}: {
  session: VotingSessionDto;
  ticket: VotingTicketDto;
  isLocked: boolean;
}) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<SeatDialog | null>(null);
  const isFinished = isOver(session);
  const canChangeHolder =
    canInVote(session, VotingAction.ChangeSeats) && !ticket.votedAt && !isFinished;

  return (
    <tr className="*:px-2 *:py-1.5 hover:bg-workspace sm:*:px-3">
      <th
        scope="row"
        className="text-start hyphens-auto break-words max-sm:w-2/5 max-sm:wrap-anywhere"
      >
        {ticket.label}
        {session.isWeighted && (
          <span className="block font-normal text-muted-foreground sm:hidden">
            {t('voting.weight', { count: ticket.weight })}
          </span>
        )}
      </th>
      <td className="wrap-anywhere">
        <SeatHolder
          ticket={ticket}
          canChange={canChangeHolder}
          onChange={() => setDialog('reassign')}
        />
        {/* A phone has no room for a column of its own. */}
        {hasStatus(session) && (
          <div className="sm:hidden">
            <TicketStatus ticket={ticket} />
          </div>
        )}
      </td>
      {session.isWeighted && (
        <td className="text-end tabular-nums max-sm:hidden">{ticket.weight}</td>
      )}
      {hasStatus(session) && (
        <td className="max-sm:hidden">
          <TicketStatus ticket={ticket} />
        </td>
      )}
      <td className="w-px whitespace-nowrap">
        <ActionBar
          isInRow
          label={ticket.label}
          more={[
            session.type.startsWith('FORM_') &&
              ticket.isGuest &&
              canChangeHolder && {
                label: t('voting.voters.guestCode'),
                onSelect: () => setDialog('guest-code'),
              },
            { label: t('voting.voters.history'), onSelect: () => setDialog('history') },
            canInVote(session, VotingAction.SetUp) &&
              !isLocked && {
                label: t('voting.voters.remove'),
                onSelect: () => setDialog('remove'),
                isDestructive: true,
              },
          ]}
        />
        <SeatDialogs
          session={session}
          ticket={ticket}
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
          <Badge className="bg-esn-orange text-black">{t('voting.voters.noHolder')}</Badge>
        ))}
    </div>
  );
}

function SeatDialogs({
  session,
  ticket,
  dialog,
  onClose,
}: {
  session: VotingSessionDto;
  ticket: VotingTicketDto;
  dialog: SeatDialog | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const removeVoter = useRemoveVoter(session.id);
  return (
    <>
      {dialog === 'reassign' && (
        <ReassignDialog sessionId={session.id} ticket={ticket} onClose={onClose} />
      )}
      {dialog === 'history' && (
        <HistoryDialog sessionId={session.id} ticket={ticket} onClose={onClose} />
      )}
      {dialog === 'guest-code' && (
        <GuestCodeDialog sessionId={session.id} ticket={ticket} onClose={onClose} />
      )}
      <ConfirmDialog
        open={dialog === 'remove'}
        title={t('voting.voters.removeTitle')}
        description={t('voting.voters.removeText', { seat: ticket.label })}
        confirmLabel={t('voting.voters.remove')}
        destructive
        onConfirm={() => removeVoter.mutateAsync(ticket.id)}
        onClose={onClose}
      />
    </>
  );
}
