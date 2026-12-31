import type { VotingSessionStatus, VotingSessionType } from '@ga-app/shared';
import type { ComponentProps, ReactNode } from 'react';
import { ItemFact, ItemHeader } from '@/components/layout/ItemHeader';
import { SessionStatusBadge, SessionTypeBadge } from './SessionBadges';
import { When } from './When';

/** The top of a vote: whether it is open, how people vote and until when. */
export function VoteHeader({
  session,
  eventName,
  back,
  actions,
}: {
  session: ComponentProps<typeof When>['session'] & {
    name: string;
    status: VotingSessionStatus;
    type: VotingSessionType;
  };
  eventName?: string | undefined;
  back?: { to: string; label: string } | undefined;
  actions?: ReactNode;
}) {
  return (
    <ItemHeader
      title={session.name}
      above={eventName}
      back={back}
      badges={
        <>
          <SessionTypeBadge type={session.type} />
          <SessionStatusBadge session={session} />
        </>
      }
      facts={
        <ItemFact>
          <When session={session} />
        </ItemFact>
      }
      actions={actions}
    />
  );
}
