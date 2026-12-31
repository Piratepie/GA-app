import { VotingSessionType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/layout/Section';
import { Donut } from '@/components/ui/donut';
import { Rows, RowTitle } from '@/components/ui/rows';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { mattersNow } from '../domain/mattersNow';
import { goesOn, isOnForm } from '../domain/session';
import { countTurnout } from '../domain/turnout';
import { useVotingSession, useVotingSessions } from '../queries';
import { useVotingAccess } from '../useVotingAccess';
import { SessionStatusBadge } from './SessionBadges';

/** For whoever runs votes, on the home page: which ones go on now, and how many have voted. */
export function RunningVotes() {
  const { t } = useTranslation();
  const { canCheck } = useVotingAccess();
  const { event } = useCurrentEvent();
  const { data } = useVotingSessions({ archived: false, eventId: '' }, { enabled: canCheck });
  const running =
    data?.sessions.filter((session) => goesOn(session) && mattersNow(session, event?.id)) ?? [];
  if (!canCheck || running.length === 0) return null;
  return (
    <Section title={t('voting.running')}>
      <Rows items={running} columns="lg:grid-cols-[minmax(0,1fr)_12rem_8.5rem]">
        {(session) => (
          <>
            <RowTitle headingLevel={3} to={`/voting/${session.id}/manage`}>
              {session.name}
            </RowTitle>
            <div className="text-sm">
              <Progress id={session.id} />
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

/** How many seats have voted, or are present. One request for each vote, and only a few go on at once. */
function Progress({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data } = useVotingSession(id);
  if (!data) return null;
  const isRollCall = data.type === VotingSessionType.ROLL_CALL;
  if (!isRollCall && !isOnForm(data)) {
    return (
      <span className="text-muted-foreground">
        {t('voting.voters.seatCount', { count: data.tickets.length })}
      </span>
    );
  }
  const present = data.tickets.filter((ticket) => ticket.presentAt).length;
  const turnout = countTurnout(data);
  const total = isRollCall ? data.tickets.length : turnout.total;
  return (
    <div className="flex items-center gap-3">
      <Donut
        className="w-11 shrink-0"
        parts={[
          {
            id: 'part',
            label: '',
            value: isRollCall ? present : turnout.voted,
            color: 'text-primary',
          },
        ]}
        total={total}
      />
      <b className="tabular-nums">
        {isRollCall
          ? t('voting.rollCall.presentCount', { present, total })
          : t('voting.control.turnout', turnout)}
      </b>
    </div>
  );
}
