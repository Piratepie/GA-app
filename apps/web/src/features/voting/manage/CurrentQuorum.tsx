import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { useQuorum } from '../api';
import { QuorumNotice } from '../components/QuorumNotice';

/** Who is present right now, for the people who are about to hold this vote. */
export function CurrentQuorum({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { data } = useQuorum(session.id);
  if (!data) return null;
  return data.quorum ? (
    <QuorumNotice quorum={data.quorum} />
  ) : (
    <Alert variant="info">{t('voting.quorum.unknown')}</Alert>
  );
}
