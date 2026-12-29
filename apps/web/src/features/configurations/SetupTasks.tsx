import { ListChecks } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { useToast } from '@/components/ui/toast';
import { useLegalDocuments } from '@/features/legal';
import { useAdminConfig, useUpdateConfig } from './queries';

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
      to: '/configurations?tab=general&part=contact',
      action: 'fillIn',
    },
    {
      key: 'contact',
      done: config.supportEmail !== '',
      to: '/configurations',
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
    updateConfig.mutate(
      { openLoginConfirmed: true },
      {
        onSuccess: () => notify(t('configurations.savedSuccess'), 'success'),
        onError: (error) => notify(error.message, 'error'),
      },
    );

  return (
    <DetailDialog
      title={t('configurations.setup.title')}
      label={
        <>
          <ListChecks className="size-4" aria-hidden="true" />
          {t('configurations.setup.title')}
        </>
      }
      variant="outline"
    >
      <ul>
        {tasks.map(({ key, to, action }) => (
          <li key={key} className="space-y-2 py-3 first:pt-0 last:pb-0">
            <h3 id={`setup-${key}`} className="font-semibold">
              {t(`configurations.setup.${key}`)}
            </h3>
            {key === 'login' && (
              <p className="text-sm text-muted-foreground">{t('configurations.setup.loginText')}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Link
                to={to}
                aria-describedby={`setup-${key}`}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t(`configurations.setup.${action}`)}
              </Link>
              {key === 'login' && (
                <Button
                  variant="outline"
                  disabled={updateConfig.isPending}
                  onClick={confirmOpenLogin}
                >
                  {t('configurations.setup.confirmLogin')}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </DetailDialog>
  );
}
