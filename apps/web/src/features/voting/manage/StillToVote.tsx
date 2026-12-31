import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Cell, Rows, RowTitle } from '@/components/ui/rows';
import { holderName } from '../domain/seats';
import { Step } from './Step';
import { TicketStatus } from './TicketStatus';

/** The seats to call while voting goes on. Nothing once everybody has voted. */
export function StillToVote({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const missing = session.tickets.filter((ticket) => !ticket.votedAt);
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
      <Rows items={missing} columns="lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_8rem]">
        {(ticket) => (
          <>
            <RowTitle headingLevel={3}>{ticket.label}</RowTitle>
            <Cell>
              {holderName(ticket) ??
                t(ticket.isGuest ? 'voting.voters.guestSeat' : 'voting.voters.noHolder')}
            </Cell>
            <Cell>{session.isWeighted && t('voting.weight', { count: ticket.weight })}</Cell>
            <div>
              <TicketStatus ticket={ticket} />
            </div>
          </>
        )}
      </Rows>
    </Step>
  );
}
