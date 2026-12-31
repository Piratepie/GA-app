import type { VotingSessionDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { useEventOptions } from '@/lib/useEventOptions';
import { VoteHeader } from './VoteHeader';

/** The page of a vote, the same for who votes and who runs it. */
export function VotePage({
  session,
  actions,
  isInNow = false,
  isNarrow = false,
  children,
}: {
  session: VotingSessionDto;
  actions?: ReactNode;
  /** The page Now already says which event it is. */
  isInNow?: boolean;
  /** One column in the middle, for who has to vote. */
  isNarrow?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const event = useEventOptions().find(({ id }) => id === session.eventId);
  return (
    <div className={cn('space-y-6', isNarrow && 'mx-auto max-w-2xl')}>
      <VoteHeader
        session={session}
        back={isInNow ? undefined : { to: '/voting', label: t('voting.back') }}
        eventName={isInNow ? undefined : event?.name}
        actions={actions}
      />
      {children}
    </div>
  );
}
