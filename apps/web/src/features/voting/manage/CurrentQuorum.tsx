import { QuorumRule, type VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Note } from '@/components/ui/note';
import { QuorumNotice } from '../components/QuorumNotice';
import { useQuorum } from '../queries';

/** Who is present right now, for the people who are about to hold this vote. */
export function CurrentQuorum({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { data } = useQuorum(session.id);
  if (!data) return null;
  if (data.quorum) return <QuorumNotice quorum={data.quorum} />;
  if (session.quorumRule === QuorumRule.NONE) return <Note>{t('voting.quorum.notNeeded')}</Note>;
  return <Note>{t(session.eventId ? 'voting.quorum.unknown' : 'voting.quorum.noEvent')}</Note>;
}
