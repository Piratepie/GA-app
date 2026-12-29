import { useTranslation } from 'react-i18next';
import { HappeningNow, Programme } from '@/features/agenda';
import { NextDates } from '@/features/calendar';
import { SetupTasks } from '@/features/configurations';
import { LatestNews } from '@/features/news';
import { RehearsalInvitation } from '@/features/rehearsal';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { usePageTitle } from '@/lib/usePageTitle';
import { OldVersionNotice } from './OldVersionNotice';

export function DashboardPage() {
  const { t } = useTranslation();
  usePageTitle(t('dashboard.title'));
  const { can, isAdmin } = useAuth();

  return (
    <div className="space-y-5 sm:space-y-8">
      <h1 className="sr-only">{t('dashboard.title')}</h1>
      {!IS_REHEARSAL && isAdmin && <OldVersionNotice />}
      {!IS_REHEARSAL && can('rehearsal.join') && <RehearsalInvitation />}
      <HappeningNow />
      <div className="grid items-start gap-x-12 gap-y-6 pt-5 sm:pt-6 lg:auto-cols-fr lg:grid-flow-col">
        <Programme />
        <NextDates />
        <LatestNews />
      </div>
      {!IS_REHEARSAL && isAdmin && <SetupTasks />}
    </div>
  );
}
