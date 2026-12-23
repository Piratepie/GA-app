import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { PendingVotesBanner } from '@/features/voting';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { CommunicationsSection } from './CommunicationsSection';
import { DeadlinesSection } from './DeadlinesSection';
import { UsefulLinksSection } from './UsefulLinksSection';

export function DashboardPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const [editMode, setEditMode] = useState(false);
  const editing = editMode && can('dashboard.manage');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('dashboard.title')}</h1>
          {config.appSubtitle && (
            <p className="mt-1 text-sm text-muted-foreground">{config.appSubtitle}</p>
          )}
        </div>
        {can('dashboard.manage') && (
          <div className="flex min-h-11 items-center gap-2">
            <Switch
              id="dashboard-edit"
              checked={editMode}
              onCheckedChange={setEditMode}
              aria-label={t('dashboard.editMode')}
            />
            <Label htmlFor="dashboard-edit">{t('dashboard.editMode')}</Label>
          </div>
        )}
      </div>

      {!config.hideVoting && <PendingVotesBanner />}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CommunicationsSection editing={editing} />
        </div>
        <div className="space-y-6">
          <DeadlinesSection editing={editing} />
          <UsefulLinksSection editing={editing} />
        </div>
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
