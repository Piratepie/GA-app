import { MonitorSmartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { usePendingVotes } from '@/features/voting';
import { type InstallWay, useInstallWay } from '@/lib/install';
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
import { hintText, readTurn, saveTurn, turnAfterClosing } from './texts';

/** Asks on the dashboard to install the app. Never while somebody still has to vote. */
export function InstallHint() {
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

  return (
    <HintCard
      way={way}
      assembly={event && isAssemblyNear(event.startsOn, now) ? event.name : null}
      isLastTime={closings.length === MOST_CLOSINGS - 1}
      onInstalled={() => save('added')}
      onClose={() => save([...closings, now])}
    />
  );
}

/** Says something else each time it appears, and does not change while somebody reads it. */
function HintCard({
  way,
  assembly,
  isLastTime,
  onInstalled,
  onClose,
}: {
  way: InstallWay;
  /** The name of an assembly that starts within a week. */
  assembly: string | null;
  isLastTime: boolean;
  onInstalled: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [turn] = useState(readTurn);
  useEffect(() => saveTurn(turn + 1), [turn]);

  const needsItForNotifications =
    way === 'ios' && !config.hidePush && !config.hideVoting && !config.hideAgenda;
  const text = hintText(turn, { isAssemblyNear: assembly !== null, needsItForNotifications });
  const close = () => {
    saveTurn(turnAfterClosing(turn));
    onClose();
  };

  return (
    <section
      aria-labelledby="install-hint"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-xl border border-border bg-surface p-4"
    >
      <div className="min-w-0 flex-1 basis-80">
        <h2 id="install-hint" className="flex items-center gap-2 font-semibold">
          <MonitorSmartphone className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {t(`install.hint.${text}.title`, { event: assembly })}
          </span>
        </h2>
        <p className="mt-1 text-base">{t(`install.hint.${text}.text`)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            needsItForNotifications
              ? 'install.hint.practicalNotifications'
              : 'install.hint.practical',
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <InstallButton
          way={way}
          onAnswer={(isInstalled) => (isInstalled ? onInstalled() : close())}
        />
        <Button variant="ghost" onClick={close}>
          {t(isLastTime ? 'install.hint.never' : 'install.hint.later')}
        </Button>
      </div>
    </section>
  );
}
