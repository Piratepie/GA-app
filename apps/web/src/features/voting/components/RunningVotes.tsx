import { VotingSessionType } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/layout/Section';
import { Donut } from '@/components/ui/donut';
import { Rows, RowTitle } from '@/components/ui/rows';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { mattersNow } from '../domain/mattersNow';
import { isOnForm } from '../domain/session';
import { goesOn } from '../domain/sessionOrder';
import { countTurnout } from '../domain/turnout';
import { useVotingSession, useVotingSessions } from '../queries';
import { SessionStatusBadge } from './SessionBadges';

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
  const total = data.tickets.length;
  const isRollCall = data.type === VotingSessionType.ROLL_CALL;
  if (!isRollCall && !(isOnForm(data) && data.startsAt)) {
    return (
      <span className="text-muted-foreground">{t('voting.checks.seats.ok', { count: total })}</span>
    );
  }
  const present = data.tickets.filter((ticket) => ticket.presentAt).length;
  const { voted } = countTurnout(data);
  return (
    <div className="flex items-center gap-3">
      <Donut
        className="w-11 shrink-0"
        parts={[
          { id: 'part', label: '', value: isRollCall ? present : voted, color: 'text-primary' },
        ]}
        total={total}
      />
      <b className="tabular-nums">
        {isRollCall
          ? t('voting.rollCall.presentCount', { present, total })
          : t('voting.control.turnout', { voted, total })}
      </b>
    </div>
  );
}
