import {
  AppWindow,
  Check,
  EllipsisVertical,
  type LucideIcon,
  PanelTop,
  Share,
  SquarePlus,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { InstallWay } from '@/lib/install';
import { usePublicConfig } from '@/lib/PublicConfigContext';

type StepsWay = Exclude<InstallWay, 'prompt'>;

/** The icons are the ones to look for in the browser. */
const ICONS: Record<StepsWay, [LucideIcon, LucideIcon, LucideIcon]> = {
  ios: [Share, SquarePlus, Check],
  mac: [PanelTop, SquarePlus, Check],
  'firefox-android': [EllipsisVertical, SquarePlus, Check],
};

export function InstallSteps({
  way,
  open,
  onClose,
  onAdded,
}: {
  way: StepsWay;
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const steps = [
    ...ICONS[way].map((icon, index) => ({
      icon,
      title: t(`install.steps.${way}.${index + 1}`),
      hint: t(`install.steps.${way}.${index + 1}Hint`),
    })),
    {
      icon: AppWindow,
      title: t('install.steps.open'),
      hint: t(config.hidePush ? 'install.steps.openHint' : 'install.steps.openAndNotifyHint'),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <div className="flex items-center gap-4 pr-10">
          <img
            src="/icon-192.png"
            alt=""
            className="h-14 w-14 shrink-0 rounded-xl border border-border bg-white"
          />
          <div className="min-w-0">
            <DialogTitle className="pr-0">{t(`install.steps.${way}.title`)}</DialogTitle>
            <DialogDescription>{t('install.steps.icon')}</DialogDescription>
          </div>
        </div>
        <ol className="mt-5 space-y-4">
          {steps.map(({ icon: Icon, title, hint }) => (
            <li key={title} className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{title}</p>
                <p className="text-sm text-muted-foreground">{hint}</p>
              </div>
            </li>
          ))}
        </ol>
        <Button className="mt-6 w-full" onClick={onAdded}>
          {t('install.steps.added')}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
