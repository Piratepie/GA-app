import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { useTranslation } from 'react-i18next';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { askToInstall, type InstallWay } from '@/lib/install';
import { InstallSteps } from './InstallSteps';

/** Opens the window of the browser, or shows the steps where a browser has none. */
export function InstallButton({
  way,
  variant,
}: {
  way: InstallWay;
  variant?: ButtonProps['variant'];
}) {
  const { t } = useTranslation();
  const { notify } = useToast();

  const install = async () => {
    if (await askToInstall()) notify(t('install.installed'), 'success');
  };

  if (way === 'prompt') {
    return (
      <Button variant={variant} onClick={() => void install()}>
        {t('install.install')}
      </Button>
    );
  }
  return (
    <BaseDialog.Root>
      <BaseDialog.Trigger render={<Button variant={variant} />}>
        {t('install.showSteps')}
      </BaseDialog.Trigger>
      <InstallSteps way={way} />
    </BaseDialog.Root>
  );
}
