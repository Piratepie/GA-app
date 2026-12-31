import { type VotingSessionDto, VotingSessionStatus } from '@ga-app/shared';
import { CalendarClock, Play, Scale, Square, Ticket, Users } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { IconFacts } from '@/components/ui/icon-facts';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { isOnForm, isOver } from '../domain/session';
import { countTurnout } from '../domain/turnout';
import { useVotingAccess } from '../useVotingAccess';

/** The rules and times of a vote, each with its icon. The header has the time until it is open. */
export function VoteFacts({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { canCheck } = useVotingAccess();
  const { startsAt, endsAt, timezone, isWeighted, plannedOpening } = session;
  const isVoting = isOnForm(session) && session.status === VotingSessionStatus.OPEN;
  const facts: ComponentProps<typeof IconFacts>['facts'] = [
    [
      Ticket,
      t(isVoting ? 'voting.ticketStatus.VOTED' : 'voting.voters.title'),
      canCheck &&
        (isVoting ? t('voting.control.ofTotal', countTurnout(session)) : session.tickets.length),
    ],
    [
      Scale,
      t('voting.voters.weight'),
      t(isWeighted ? 'voting.details.weighted' : 'voting.details.oneEach'),
    ],
    [Users, t('voting.form.quorum'), t(`voting.quorum.short.${session.quorumRule}`)],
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
        : isOver(session) && endsAt && formatDateTime(endsAt, timezone),
    ],
  ];
  return <IconFacts facts={facts} />;
}
