import type { VotingSessionDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/layout/Section';
import { LinkedDates } from '@/features/calendar';
import { VoteFacts } from './VoteFacts';

/** Everything about a vote that is not in its header, for who runs or checks it. */
export function VoteInfo({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <VoteFacts session={session} />
      <p className="text-sm text-muted-foreground">{t(`voting.typeHints.${session.type}`)}</p>
      {session.description && (
        <Section title={t('common.description')}>
          <p className="max-w-prose wrap-anywhere whitespace-pre-wrap">{session.description}</p>
        </Section>
      )}
      <LinkedDates type="VOTE" id={session.id} name={session.name} />
    </div>
  );
}
