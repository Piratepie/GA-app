import type { AdminConfiguration } from '@ga-app/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { toUpdateConfigurationPayload, useUpdateConfig } from '../api';

export function ModulesFeaturesTab({ config }: { config: AdminConfiguration }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const updateConfig = useUpdateConfig();

  const [hideAgenda, setHideAgenda] = useState(config.hideAgenda);
  const [hideProposals, setHideProposals] = useState(config.hideProposals);
  const [hideQATopics, setHideQATopics] = useState(config.hideQATopics);
  const [hideOpportunities, setHideOpportunities] = useState(config.hideOpportunities);
  const [hideVoting, setHideVoting] = useState(config.hideVoting);
  const [hideBadges, setHideBadges] = useState(config.hideBadges);
  const [hidePush, setHidePush] = useState(config.hidePush);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setHideAgenda(config.hideAgenda);
    setHideProposals(config.hideProposals);
    setHideQATopics(config.hideQATopics);
    setHideOpportunities(config.hideOpportunities);
    setHideVoting(config.hideVoting);
    setHideBadges(config.hideBadges);
    setHidePush(config.hidePush);
  }, [config]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    try {
      await updateConfig.mutateAsync(
        toUpdateConfigurationPayload(config, {
          hideAgenda,
          hideProposals,
          hideQATopics,
          hideOpportunities,
          hideVoting,
          hideBadges,
          hidePush,
        }),
      );
      notify(t('configurations.savedSuccess'), 'success');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save module toggles');
    }
  };

  const rows = [
    {
      id: 'toggle-hide-agenda',
      label: t('configurations.modules.hideAgenda'),
      description: t('configurations.modules.hideAgendaDesc'),
      checked: hideAgenda,
      onChange: setHideAgenda,
    },
    {
      id: 'toggle-hide-proposals',
      label: t('configurations.modules.hideProposals'),
      description: t('configurations.modules.hideProposalsDesc'),
      checked: hideProposals,
      onChange: setHideProposals,
    },
    {
      id: 'toggle-hide-qa',
      label: t('configurations.modules.hideQATopics'),
      description: t('configurations.modules.hideQATopicsDesc'),
      checked: hideQATopics,
      onChange: setHideQATopics,
    },
    {
      id: 'toggle-hide-opportunities',
      label: t('configurations.modules.hideOpportunities'),
      description: t('configurations.modules.hideOpportunitiesDesc'),
      checked: hideOpportunities,
      onChange: setHideOpportunities,
    },
    {
      id: 'toggle-hide-voting',
      label: t('configurations.modules.hideVoting'),
      description: t('configurations.modules.hideVotingDesc'),
      checked: hideVoting,
      onChange: setHideVoting,
    },
    {
      id: 'toggle-hide-badges',
      label: t('configurations.modules.hideBadges'),
      description: t('configurations.modules.hideBadgesDesc'),
      checked: hideBadges,
      onChange: setHideBadges,
    },
    {
      id: 'toggle-hide-push',
      label: t('configurations.modules.hidePush'),
      description: t('configurations.modules.hidePushDesc'),
      checked: hidePush,
      onChange: setHidePush,
    },
  ];

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>{t('configurations.modules.cardTitle')}</CardTitle>
          <CardDescription>{t('configurations.modules.cardDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {rows.map((row) => (
            <div
              key={row.id}
              className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-1"
            >
              <div className="space-y-0.5">
                <label
                  htmlFor={row.id}
                  className="block cursor-pointer text-sm font-semibold text-foreground"
                >
                  {row.label}
                </label>
                <p className="text-xs text-muted-foreground">{row.description}</p>
              </div>
              <Switch
                id={row.id}
                checked={row.checked}
                onCheckedChange={row.onChange}
                aria-label={row.label}
              />
            </div>
          ))}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={updateConfig.isPending}>
            {updateConfig.isPending ? t('common.saving') : t('configurations.modules.saveModules')}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
