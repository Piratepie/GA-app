import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { HappeningNow } from '@/features/agenda';
import { NextDates } from '@/features/calendar';
import { SetupTasks } from '@/features/configurations';
import { LatestNews } from '@/features/news';
import { RehearsalInvitation } from '@/features/rehearsal';
import { RunningVotes } from '@/features/voting';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { usePageTitle } from '@/lib/usePageTitle';
import { OldVersionNotice } from './OldVersionNotice';

export function DashboardPage() {
  const { t } = useTranslation();
  usePageTitle(t('dashboard.title'));
  const { can, isAdmin } = useAuth();
  const { config } = usePublicConfig();

  return (
    <div className="space-y-4 sm:space-y-6">
      <h1 className="sr-only">{t('dashboard.title')}</h1>
      {!IS_REHEARSAL && isAdmin && <OldVersionNotice />}
      {!IS_REHEARSAL && can('rehearsal.join') && <RehearsalInvitation />}
      <div className="grid items-start gap-8 lg:gap-x-14 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-8">
          <HappeningNow />
          {!config.hideVoting && (
            <Suspense fallback={null}>
              <RunningVotes />
            </Suspense>
          )}
        </div>
        <div className="min-w-0 space-y-8">
          {!IS_REHEARSAL && isAdmin && <SetupTasks />}
          <NextDates />
          <LatestNews />
        </div>
      </div>
    </div>
  );
}
