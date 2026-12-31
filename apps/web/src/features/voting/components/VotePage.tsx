import type { VotingSessionDto } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/layout/PageHeader';
import { SessionStatusBadge, SessionTypeBadge } from './SessionBadges';

/** The top of a vote, the same for who votes and who runs it. */
export function VotePage({
  session,
  actions,
  intro,
  hasBackLink = true,
  children,
}: {
  session: VotingSessionDto;
  actions?: ReactNode;
  intro?: ReactNode;
  hasBackLink?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <PageHeader
        title={session.name}
        {...(hasBackLink && { back: { to: '/voting', label: t('voting.back') } })}
        badges={
          <>
            <SessionTypeBadge type={session.type} />
            <SessionStatusBadge session={session} />
          </>
        }
        actions={actions}
      >
        {intro}
      </PageHeader>
      {children}
    </div>
  );
}
