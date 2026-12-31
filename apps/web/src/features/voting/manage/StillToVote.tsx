import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { Cell, Rows, RowTitle } from '@/components/ui/rows';
import { formatShare } from '@/lib/formatShare';
import { useNotifyError } from '@/lib/useNotifyError';
import { HolderName } from '../components/HolderName';
import { isAbsent, lacksHolder } from '../domain/seats';
import { useSetPresence } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { TicketStatus } from '../voters/TicketStatus';
import { Step } from './Step';

/** The same for both lists, so that they line up. */
const COLUMNS = 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_9rem]';

/** The seats to call while voting goes on. Nothing once everybody has voted. */
export function StillToVote({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const missing = session.tickets.filter((ticket) => !ticket.votedAt && !ticket.blockedBy);
  if (missing.length === 0) return null;
  return (
    <Step
      title={`${t('voting.control.stillToVote')} (${missing.length})`}
      actions={
        <Link
          to="?tab=voters"
          replace
          className={buttonVariants({ variant: 'link', className: '-my-2' })}
        >
          {t('voting.control.allVoters')}
        </Link>
      }
    >
      <Rows
        items={missing}
        columns={COLUMNS}
        names={[
          t('voting.voters.seat'),
          t('voting.voters.whoVotes'),
          session.isWeighted ? t('voting.voters.share') : '',
          t('voting.voters.status'),
        ]}
      >
        {(ticket) => (
          <>
            <RowTitle headingLevel={3}>{ticket.label}</RowTitle>
            <Cell>
              <HolderName ticket={ticket} />
            </Cell>
            <Cell>{session.isWeighted && formatShare(ticket.weight, session.totalWeight)}</Cell>
            <div>
              <TicketStatus ticket={ticket} />
            </div>
          </>
        )}
      </Rows>
    </Step>
  );
}

/** The seats that nobody can vote with, and why. Whoever comes in late can still be let in. */
export function CannotVote({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { canManage } = useVotingAccess();
  const onError = useNotifyError();
  const setPresence = useSetPresence(session.id);
  const blocked = session.tickets.filter((ticket) => ticket.blockedBy);
  if (blocked.length === 0) return null;
  return (
    <Step title={`${t('voting.blocked.title')} (${blocked.length})`}>
      <Rows
        items={blocked}
        columns={COLUMNS}
        names={[
          t('voting.voters.seat'),
          t('voting.voters.whoVotes'),
          t('voting.voters.status'),
          '',
        ]}
      >
        {(ticket) => (
          <>
            <RowTitle headingLevel={3}>{ticket.label}</RowTitle>
            <Cell>{!lacksHolder(ticket) && <HolderName ticket={ticket} />}</Cell>
            <div>
              <TicketStatus ticket={ticket} />
            </div>
            <div>
              {canManage && isAbsent(ticket) && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={setPresence.isPending}
                  onClick={() =>
                    setPresence.mutate({ ticketId: ticket.id, present: true }, { onError })
                  }
                >
                  {t('voting.blocked.letIn')}
                  <span className="sr-only">: {ticket.label}</span>
                </Button>
              )}
            </div>
          </>
        )}
      </Rows>
    </Step>
  );
}
