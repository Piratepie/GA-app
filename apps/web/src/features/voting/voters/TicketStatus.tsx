import type { VotingTicketDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

/** Whether a seat has opened its ballot or voted, or why nobody can vote with it. */
export function TicketStatus({
  ticket,
  isOpened = true,
}: {
  ticket: VotingTicketDto;
  /** Before a vote opens there is only something to say about seats that cannot vote. */
  isOpened?: boolean;
}) {
  const { t } = useTranslation();
  if (ticket.blockedBy) {
    return <Badge variant="warning">{t(`voting.blocked.${ticket.blockedBy}`)}</Badge>;
  }
  if (!isOpened) return null;
  return (
    <Badge variant={ticket.votedAt ? 'success' : 'secondary'}>
      {t(`voting.ticketStatus.${ticket.status}`)}
    </Badge>
  );
}
