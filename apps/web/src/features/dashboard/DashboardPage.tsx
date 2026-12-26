import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { NextDates } from '@/features/calendar';
import { SetupTasks } from '@/features/configurations';
import { InstallHint } from '@/features/install';
import { LatestNews } from '@/features/news';
import { RehearsalInvitation } from '@/features/rehearsal';
import { PendingVotesBanner } from '@/features/voting';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { OldVersionNotice } from './OldVersionNotice';

export function DashboardPage() {
  const { t } = useTranslation();
  const { can, isAdmin } = useAuth();
  const { config } = usePublicConfig();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('dashboard.title')}</h1>
          {config.appSubtitle && (
            <p className="mt-1 text-sm text-muted-foreground">{config.appSubtitle}</p>
          )}
        </div>
      </div>

      {!IS_REHEARSAL && isAdmin && <OldVersionNotice />}
      {!IS_REHEARSAL && isAdmin && <SetupTasks />}
      {!IS_REHEARSAL && can('rehearsal.join') && <RehearsalInvitation />}
      {!config.hideVoting && <PendingVotesBanner />}
      <InstallHint />

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LatestNews />
        </div>
        <NextDates />
      </div>

      {can('statistics.view') && (
        <section aria-labelledby="statistics" className="space-y-3">
          <h2 id="statistics" className="text-xl font-bold">
            {t('statistics.title')}
          </h2>
          <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
            <p className="text-sm text-muted-foreground">{t('statistics.intro')}</p>
            <Link to="/statistics" className={buttonVariants({ variant: 'outline' })}>
              {t('statistics.open')}
            </Link>
          </Card>
        </section>
      )}
    </div>
  );
}
