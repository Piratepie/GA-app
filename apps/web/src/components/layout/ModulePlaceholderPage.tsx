import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { usePublicConfig } from '@/lib/PublicConfigContext';

type PlaceholderModule = 'dashboard' | 'topics' | 'opportunities' | 'voting';

const TITLE_KEYS: Record<PlaceholderModule, string> = {
  dashboard: 'modules.dashboardTitle',
  topics: 'modules.topicsTitle',
  opportunities: 'modules.opportunitiesTitle',
  voting: 'modules.votingTitle',
};

const DESC_KEYS: Record<PlaceholderModule, string> = {
  dashboard: 'modules.dashboardDescription',
  topics: 'modules.topicsDescription',
  opportunities: 'modules.opportunitiesDescription',
  voting: 'modules.votingDescription',
};

export function ModulePlaceholderPage({ moduleKey }: { moduleKey: PlaceholderModule }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t(TITLE_KEYS[moduleKey])}
        </h1>
        {config.appSubtitle && (
          <p className="mt-1 text-sm text-muted-foreground">{config.appSubtitle}</p>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{config.appTitle}</CardTitle>
          <CardDescription>{t(DESC_KEYS[moduleKey])}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Timezone: <strong className="text-foreground">{config.timezone}</strong> · Voting entity
            label: <strong className="text-foreground">{config.votingEntityLabel}</strong>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
