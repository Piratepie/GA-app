import type { VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';

export function SessionStatusBadge({ status }: { status: VotingSessionStatus }) {
  const { t } = useTranslation();
  const variant = status === 'OPEN' ? 'success' : status === 'PUBLISHED' ? 'default' : 'secondary';
  return <Badge variant={variant}>{t(`voting.status.${status}`)}</Badge>;
}

export function SessionTypeBadge({ type }: { type: VotingSessionType }) {
  const { t } = useTranslation();
  return <Badge variant="outline">{t(`voting.types.${type}`)}</Badge>;
}
