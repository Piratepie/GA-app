import type { VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

const STATUS_VARIANTS = {
  DRAFT: 'medium',
  SCHEDULED: 'medium',
  READY: 'secondary',
  OPEN: 'success',
  ENDED: 'ended',
  PUBLISHED: 'secondary',
} as const satisfies Record<VotingSessionStatus, string>;

export function SessionStatusBadge({ session }: { session: { status: VotingSessionStatus } }) {
  const { t } = useTranslation();
  const { status } = session;
  return <Badge variant={STATUS_VARIANTS[status]}>{t(`voting.status.${status}`)}</Badge>;
}

const TYPE_COLORS = {
  FORM_SECRET: 'bg-esn-pink-fill text-white',
  FORM_PUBLIC: 'bg-esn-dark-blue text-white',
  IMMEDIATE: 'bg-esn-cyan text-black',
  ROLL_CALL: 'bg-yellow text-black',
} as const satisfies Record<VotingSessionType, string>;

/** How people vote. The colours are those of the app before this one. */
export function SessionTypeBadge({ type }: { type: VotingSessionType }) {
  const { t } = useTranslation();
  return <Badge className={TYPE_COLORS[type]}>{t(`voting.types.${type}`)}</Badge>;
}
