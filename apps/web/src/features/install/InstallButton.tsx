import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { askToInstall, type InstallWay } from '@/lib/install';
import { InstallSteps } from './InstallSteps';

/** Opens the window of the browser, or shows the steps where a browser has none. */
export function InstallButton({
  way,
  variant,
  onAnswer,
}: {
  way: InstallWay;
  variant?: ButtonProps['variant'];
  /** Whether somebody installed it. Closing the steps is not an answer. */
  onAnswer?: (isInstalled: boolean) => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [showsSteps, setShowsSteps] = useState(false);

  const install = async () => {
    const isInstalled = await askToInstall();
    if (isInstalled) notify(t('install.installed'), 'success');
    onAnswer?.(isInstalled);
  };

  if (way === 'prompt') {
    return (
      <Button variant={variant} onClick={() => void install()}>
        {t('install.install')}
      </Button>
    );
  }
  return (
    <>
      <Button variant={variant} onClick={() => setShowsSteps(true)}>
        {t('install.showSteps')}
      </Button>
      <InstallSteps
        way={way}
        open={showsSteps}
        onClose={() => setShowsSteps(false)}
        onAdded={() => {
          setShowsSteps(false);
          onAnswer?.(true);
        }}
      />
    </>
  );
}
