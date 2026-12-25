import { Monitor, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { setThemeChoice, THEME_CHOICES, useTheme } from '@/lib/theme';

const ICONS = { auto: Monitor, light: Sun, dark: Moon };

export function ThemeChoice() {
  const { t } = useTranslation();
  const { choice } = useTheme();

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t('profile.theme.title')}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {THEME_CHOICES.map((option) => {
          const Icon = ICONS[option];
          return (
            <label
              key={option}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-input-border px-3 text-sm has-checked:border-primary has-checked:bg-primary has-checked:font-semibold has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                name="theme"
                className="sr-only"
                checked={choice === option}
                onChange={() => setThemeChoice(option)}
              />
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t(`profile.theme.${option}`)}
            </label>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t('profile.theme.hint')}</p>
    </fieldset>
  );
}
