import type { VotingTicketDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

/** Whether a seat has opened its ballot or voted. */
export function TicketStatus({ ticket }: { ticket: VotingTicketDto }) {
  const { t } = useTranslation();
  return (
    <Badge variant={ticket.votedAt ? 'success' : 'secondary'}>
      {t(`voting.ticketStatus.${ticket.status}`)}
    </Badge>
  );
}
