import type { VotingTicketDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { holderName } from '../domain/seats';

/** Who votes with a seat, also when that is a guest or nobody. */
export function HolderName({ ticket }: { ticket: VotingTicketDto }) {
  const { t } = useTranslation();
  return (
    holderName(ticket) ?? t(ticket.isGuest ? 'voting.voters.guestSeat' : 'voting.voters.noHolder')
  );
}
