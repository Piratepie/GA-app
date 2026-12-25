import { useTranslation } from 'react-i18next';
import { useInstallWay } from '@/lib/install';
import { InstallButton } from './InstallButton';

/** One line with the button, for a page where people look for it. Empty when there is no need. */
export function InstallRow({ text }: { text: string }) {
  const { t } = useTranslation();
  const way = useInstallWay();
  if (!way) return null;
  return (
    <section
      aria-label={t('install.install')}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="min-w-0 flex-1 basis-56 text-sm">{text}</p>
      <InstallButton way={way} variant="outline" />
    </section>
  );
}
