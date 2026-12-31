import { VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { Eye, Hand, Lock, type LucideIcon, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';

type SessionState = { status: VotingSessionStatus; type: VotingSessionType };

/** The key of the text for a status. A roll call never starts: people check in from the beginning. */
export const statusKey = ({ status, type }: SessionState) =>
  `voting.status.${type === VotingSessionType.ROLL_CALL && status === VotingSessionStatus.READY ? 'checkInOpen' : status}`;

const STATUS_VARIANTS = {
  DRAFT: 'secondary',
  SCHEDULED: 'secondary',
  READY: 'secondary',
  OPEN: 'success',
  ENDED: 'warning',
  PUBLISHED: 'default',
} as const satisfies Record<VotingSessionStatus, string>;

export function SessionStatusBadge({ session }: { session: SessionState }) {
  const { t } = useTranslation();
  const isCheckIn =
    session.type === VotingSessionType.ROLL_CALL && session.status === VotingSessionStatus.READY;
  const status = isCheckIn ? VotingSessionStatus.OPEN : session.status;
  return (
    <Badge variant={STATUS_VARIANTS[status]} isLive={status === VotingSessionStatus.OPEN}>
      {t(statusKey(session))}
    </Badge>
  );
}

const TYPE_ICONS: Record<VotingSessionType, { icon: LucideIcon; colour: string }> = {
  FORM_SECRET: { icon: Lock, colour: 'text-esn-pink-text' },
  FORM_PUBLIC: { icon: Eye, colour: 'text-accent-foreground' },
  IMMEDIATE: { icon: Hand, colour: 'text-esn-orange-text' },
  ROLL_CALL: { icon: UserCheck, colour: 'text-esn-green-text' },
};

/** How people vote. Each way has its own icon and colour everywhere. */
export function SessionTypeBadge({ type }: { type: VotingSessionType }) {
  const { t } = useTranslation();
  const { icon: Icon, colour } = TYPE_ICONS[type];
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
      <Icon className={cn('size-4 shrink-0', colour)} aria-hidden="true" />
      {t(`voting.types.${type}`)}
    </span>
  );
}
