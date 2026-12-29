import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toggleTheme, useIsDark } from '@/lib/theme';

/** Switches between light and dark. The icon and the name say what it switches to. */
export function ThemeToggle() {
  const { t } = useTranslation();
  const isDark = useIsDark();
  const label = t(isDark ? 'nav.useLight' : 'nav.useDark');
  const Icon = isDark ? Sun : Moon;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={toggleTheme}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control hover:bg-rail-active"
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}
