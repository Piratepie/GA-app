import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useLegalDocuments } from '@/features/legal';
import { toUpdateConfigurationPayload, useAdminConfig, useUpdateConfig } from './api';

/** What an administrator still has to do before others use the app. It reminds, and blocks nothing. */
export function SetupTasks() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { data: config } = useAdminConfig();
  const { data: legal } = useLegalDocuments();
  const updateConfig = useUpdateConfig();
  if (!config || !legal) return null;

  const tasks = [
    {
      key: 'organisation',
      done: config.legalEntityName !== '',
      to: '/configurations?tab=general',
      action: 'fillIn',
    },
    {
      key: 'contact',
      done: config.supportEmail !== '',
      to: '/configurations?tab=general',
      action: 'fillIn',
    },
    {
      key: 'privacy',
      done: config.privacyPolicyUrl !== '' || legal.documents.some((doc) => doc.isPublished),
      to: '/legal',
      action: 'openPrivacy',
    },
    {
      key: 'login',
      done:
        config.openLoginConfirmed ||
        config.allowedCountries.length > 0 ||
        config.allowedSections.length > 0,
      to: '/configurations?tab=access',
      action: 'limitLogin',
    },
  ].filter((task) => !task.done);
  if (tasks.length === 0) return null;

  const confirmOpenLogin = () =>
    updateConfig.mutate(toUpdateConfigurationPayload(config, { openLoginConfirmed: true }), {
      onSuccess: () => notify(t('configurations.savedSuccess'), 'success'),
      onError: (error) => notify(error.message, 'error'),
    });

  return (
    <Card role="region" aria-labelledby="setup-tasks">
      <CardHeader>
        <h2 id="setup-tasks" className="text-lg font-semibold tracking-tight">
          {t('configurations.setup.title')}
        </h2>
        <CardDescription>{t('configurations.setup.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {tasks.map(({ key, to, action }) => (
            <li key={key} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 basis-72">
                <h3 id={`setup-${key}`} className="font-semibold">
                  {t(`configurations.setup.${key}`)}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {t(`configurations.setup.${key}Text`)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {key === 'login' && (
                  <Button
                    variant="outline"
                    disabled={updateConfig.isPending}
                    onClick={confirmOpenLogin}
                  >
                    {t('configurations.setup.confirmLogin')}
                  </Button>
                )}
                <Link
                  to={to}
                  aria-describedby={`setup-${key}`}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  {t(`configurations.setup.${action}`)}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
