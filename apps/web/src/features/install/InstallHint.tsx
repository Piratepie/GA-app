import { MonitorSmartphone } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { usePendingVotes } from '@/features/voting';
import { useInstallWay } from '@/lib/install';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import {
  type HintHistory,
  isAssemblyNear,
  isHintDue,
  MOST_CLOSINGS,
  readHintHistory,
  saveHintHistory,
} from './hint';
import { InstallButton } from './InstallButton';

/** Asks on the dashboard to install the app. Never while somebody still has to vote. */
export function InstallHint() {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const way = useInstallWay();
  const [history, setHistory] = useState(readHintHistory);
  const { event, isLoading } = useCurrentEvent();
  const { data: pending } = usePendingVotes(!config.hideVoting);

  const now = new Date();
  if (!way || isLoading || !isHintDue(history, event?.startsOn, now)) return null;
  if (!config.hideVoting && pending?.sessions.length !== 0) return null;

  const save = (next: HintHistory) => {
    saveHintHistory(next);
    setHistory(next);
    // The button that had the focus is gone
    document.getElementById('main-content')?.focus({ preventScroll: true });
  };
  const closings = history === 'added' ? [] : history;
  const close = () => save([...closings, now]);

  const needsItForNotifications =
    way === 'ios' && !config.hidePush && !config.hideVoting && !config.hideAgenda;
  const reason = needsItForNotifications ? 'notifications' : 'oneTap';
  const title =
    event && isAssemblyNear(event.startsOn, now)
      ? t('install.hint.assemblyTitle', { event: event.name })
      : t(`install.hint.${reason}Title`);

  return (
    <section
      aria-labelledby="install-hint"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-xl border border-border bg-surface p-4"
    >
      <div className="min-w-0 flex-1 basis-80">
        <h2 id="install-hint" className="flex items-center gap-2 font-semibold">
          <MonitorSmartphone className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        <p className="mt-1 text-base">{t(`install.hint.${reason}`)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <InstallButton
          way={way}
          onAnswer={(isInstalled) => (isInstalled ? save('added') : close())}
        />
        <Button variant="ghost" onClick={close}>
          {t(closings.length === MOST_CLOSINGS - 1 ? 'install.hint.never' : 'install.hint.later')}
        </Button>
      </div>
    </section>
  );
}
