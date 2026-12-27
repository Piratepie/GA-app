import type { VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

type SessionState = { status: VotingSessionStatus; type: VotingSessionType };

/** The key of the text for a status. A roll call never starts: people check in from the beginning. */
export const statusKey = ({ status, type }: SessionState) =>
  `voting.status.${type === 'ROLL_CALL' && status === 'READY' ? 'checkInOpen' : status}`;

export function SessionStatusBadge({ session }: { session: SessionState }) {
  const { t } = useTranslation();
  const { status } = session;
  const variant = status === 'OPEN' ? 'success' : status === 'PUBLISHED' ? 'default' : 'secondary';
  return <Badge variant={variant}>{t(statusKey(session))}</Badge>;
}

export function SessionTypeBadge({ type }: { type: VotingSessionType }) {
  const { t } = useTranslation();
  return <Badge variant="outline">{t(`voting.types.${type}`)}</Badge>;
}
