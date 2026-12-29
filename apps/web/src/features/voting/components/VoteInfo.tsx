import type { VotingSessionDto } from '@ga-app/shared';
import { CalendarClock, CalendarDays, Flag, Play, Scale, Square, Ticket } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { IconFacts } from '@/components/ui/icon-facts';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useEventOptions } from '@/lib/useEventOptions';
import { isOnForm, isOver } from '../domain/session';
import { countTurnout } from '../domain/turnout';

/** What there is to know about a vote at the left, and the rest beside it. */
export function BesideVoteInfo({
  session,
  children,
}: {
  session: VotingSessionDto;
  children: ReactNode;
}) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      {/* On a phone the ballots come first. */}
      <div className="min-w-0 space-y-5 lg:order-last">{children}</div>
      <VoteInfo session={session} />
    </div>
  );
}

function VoteInfo({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const event = useEventOptions().find(({ id }) => id === session.eventId);
  const { type, description, startsAt, endsAt, timezone, isWeighted, plannedOpening } = session;
  // Only who manages the vote gets every seat.
  const turnout = session.canManage ? countTurnout(session) : null;
  return (
    <Card className="space-y-5">
      <IconFacts
        facts={[
          [CalendarDays, t('voting.form.event'), event?.name],
          [Ticket, t('voting.tabs.voters'), turnout?.total],
          [
            Flag,
            t('voting.control.turnoutLabel'),
            turnout && startsAt && isOnForm(session) && t('voting.control.turnout', turnout),
          ],
          [
            Scale,
            t('voting.voters.weight'),
            t(isWeighted ? 'voting.details.weighted' : 'voting.details.oneEach'),
          ],
          [
            CalendarClock,
            t('voting.plan.opensAt'),
            plannedOpening && formatDateTime(plannedOpening.startsAt, config.timezone),
          ],
          [Play, t('voting.details.started'), startsAt && formatDateTime(startsAt, timezone)],
          [
            Square,
            t(isOver(session) ? 'voting.details.ended' : 'voting.plan.closesAt'),
            plannedOpening
              ? formatDateTime(plannedOpening.endsAt, config.timezone)
              : endsAt && formatDateTime(endsAt, timezone),
          ],
        ]}
      />
      <p className="text-sm text-muted-foreground">{t(`voting.typeHints.${type}`)}</p>
      {description && <p className="wrap-anywhere whitespace-pre-wrap">{description}</p>}
    </Card>
  );
}
