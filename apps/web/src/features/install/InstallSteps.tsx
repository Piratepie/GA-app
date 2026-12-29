import { Dialog as BaseDialog } from '@base-ui/react/dialog';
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
import { DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { InstallWay } from '@/lib/install';
import { usePublicConfig } from '@/lib/PublicConfigContext';

type StepsWay = Exclude<InstallWay, 'prompt'>;

/** The icons are the ones to look for in the browser. */
const ICONS: Record<StepsWay, [LucideIcon, LucideIcon, LucideIcon]> = {
  ios: [Share, SquarePlus, Check],
  mac: [PanelTop, SquarePlus, Check],
  'firefox-android': [EllipsisVertical, SquarePlus, Check],
};

export function InstallSteps({ way }: { way: StepsWay }) {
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
    <DialogContent className="space-y-4">
      <div className="flex items-start gap-3 pe-10">
        <img
          src="/icon-192.png"
          alt=""
          className="size-10 shrink-0 rounded-control border border-border bg-white"
        />
        <div className="min-w-0">
          <DialogTitle className="pe-0">{t(`install.steps.${way}.title`)}</DialogTitle>
          <DialogDescription>{t('install.steps.icon')}</DialogDescription>
        </div>
      </div>
      <ol className="space-y-2">
        {steps.map(({ icon: Icon, title, hint }) => (
          <li key={title} className="flex gap-3">
            <Icon className="mt-1 size-4 shrink-0 text-accent-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-sm text-muted-foreground">{hint}</p>
            </div>
          </li>
        ))}
      </ol>
      <BaseDialog.Close render={<Button className="w-full" />}>
        {t('install.steps.added')}
      </BaseDialog.Close>
    </DialogContent>
  );
}
