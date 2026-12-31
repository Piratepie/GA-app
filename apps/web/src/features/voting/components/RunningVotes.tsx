import { useTranslation } from 'react-i18next';
import { Section } from '@/components/layout/Section';
import { Rows, RowTitle } from '@/components/ui/rows';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { mattersNow } from '../domain/mattersNow';
import { goesOn } from '../domain/sessionOrder';
import { useVotingSessions } from '../queries';
import { SessionStatusBadge } from './SessionBadges';
import { VoteProgress } from './VoteProgress';

/** For whoever runs votes, on the home page: which ones go on now, and how many have voted. */
export function RunningVotes() {
  const { t } = useTranslation();
  const { event } = useCurrentEvent();
  const { data } = useVotingSessions({ archived: false, eventId: '' });
  const running =
    data?.sessions.filter(
      (session) => session.canManage && goesOn(session) && mattersNow(session, event?.id),
    ) ?? [];
  if (running.length === 0) return null;
  return (
    <Section title={t('voting.running')}>
      <Rows items={running} columns="lg:grid-cols-[minmax(0,1fr)_12rem_8.5rem]">
        {(session) => (
          <>
            <RowTitle headingLevel={3} to={`/voting/${session.id}/manage`}>
              {session.name}
            </RowTitle>
            <div className="text-sm">
              <VoteProgress session={session} seats={undefined} />
            </div>
            <div>
              <SessionStatusBadge session={session} />
            </div>
          </>
        )}
      </Rows>
    </Section>
  );
}
