import type { AgendaItemDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { usePublicConfig } from '@/lib/PublicConfigContext';

const LINK =
  'inline-flex min-h-11 items-center font-semibold text-esn-cyan-text underline-offset-4 hover:underline';

/** To the documents and the vote of an item, as far as the reader may see them. */
export function ItemLinks({ item }: { item: AgendaItemDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const proposal = !config.hideProposals && item.proposal?.name ? item.proposal : null;
  const topic = !config.hideQATopics && item.topic?.name ? item.topic : null;
  const vote = !config.hideVoting && item.votingSession?.name ? item.votingSession : null;
  if (!proposal && !topic && !vote) return null;
  return (
    <p className="flex flex-wrap gap-x-5 text-sm">
      {proposal && (
        <Link to={`/proposals/${proposal.id}`} className={LINK}>
          {t('agenda.toProposal', { name: proposal.name })}
        </Link>
      )}
      {topic && (
        <Link to={`/topics/${topic.id}`} className={LINK}>
          {t('agenda.toTopic', { name: topic.name })}
        </Link>
      )}
      {vote && (
        <Link to={`/voting/${vote.id}`} className={LINK}>
          {t('agenda.toVote', { name: vote.name })}
        </Link>
      )}
    </p>
  );
}
