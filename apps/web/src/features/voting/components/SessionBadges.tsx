import { VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

type SessionState = { status: VotingSessionStatus; type: VotingSessionType };

/** The key of the text for a status. A roll call never starts: people check in from the beginning. */
export const statusKey = ({ status, type }: SessionState) =>
  `voting.status.${type === VotingSessionType.ROLL_CALL && status === VotingSessionStatus.READY ? 'checkInOpen' : status}`;

const STATUS_COLOURS: Record<VotingSessionStatus, string> = {
  DRAFT: 'bg-track text-foreground',
  SCHEDULED: 'bg-track text-foreground',
  READY: 'bg-track text-foreground',
  OPEN: 'bg-esn-green text-black',
  ENDED: 'bg-esn-orange text-black',
  PUBLISHED: 'bg-accent-surface text-accent-foreground',
};

export function SessionStatusBadge({ session }: { session: SessionState }) {
  const { t } = useTranslation();
  const isCheckIn =
    session.type === VotingSessionType.ROLL_CALL && session.status === VotingSessionStatus.READY;
  return (
    <Badge className={STATUS_COLOURS[isCheckIn ? VotingSessionStatus.OPEN : session.status]}>
      {t(statusKey(session))}
    </Badge>
  );
}

const TYPE_COLOURS: Record<VotingSessionType, string> = {
  FORM_SECRET: 'bg-esn-pink-fill text-white',
  FORM_PUBLIC: 'bg-esn-dark-blue text-white',
  IMMEDIATE: 'bg-esn-cyan text-black',
  ROLL_CALL: 'bg-foreground text-background',
};

/** How people vote. Each way has its own colour everywhere. */
export function SessionTypeBadge({ type }: { type: VotingSessionType }) {
  const { t } = useTranslation();
  return <Badge className={TYPE_COLOURS[type]}>{t(`voting.types.${type}`)}</Badge>;
}
