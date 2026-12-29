import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/layout/Section';
import { Facts } from '@/components/ui/facts';
import { BesideVoteInfo } from '../components/VoteInfo';

/** The quorum of a vote and the people who work on it, also for who may not change them. */
export function DetailsTab({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { scrutineers, helpers } = session;
  return (
    <BesideVoteInfo session={session}>
      <Section title={t('voting.details.settings')}>
        <Facts
          facts={[[t('voting.form.quorum'), t(`voting.quorum.rules.${session.quorumRule}`)]]}
        />
      </Section>
      <Section title={t('voting.details.team')}>
        <Facts
          facts={[
            [
              t('voting.form.scrutineers'),
              scrutineers.length > 0 ? <Names names={scrutineers} /> : t('voting.voters.nobody'),
            ],
            [
              t('voting.form.helpers'),
              helpers.length > 0 && (
                <Names names={helpers.map(({ userId, roleName }) => `${userId}: ${roleName}`)} />
              ),
            ],
          ]}
        />
        <p className="max-w-prose text-sm text-muted-foreground">{t('voting.details.teamHint')}</p>
      </Section>
    </BesideVoteInfo>
  );
}

const Names = ({ names }: { names: string[] }) => (
  <ul>
    {names.map((name) => (
      <li key={name}>{name}</li>
    ))}
  </ul>
);
