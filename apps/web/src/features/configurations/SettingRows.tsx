import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { Label } from '@/components/ui/label';

export function SettingDelete({ name, onClick }: { name: string; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`${t('common.delete')}: ${name}`}
      title={t('common.delete')}
      aria-haspopup="dialog"
      className="text-muted-foreground hover:text-danger"
      onClick={onClick}
    >
      <Trash2 className="size-4" aria-hidden="true" />
    </Button>
  );
}

/** Shows save as soon as there is a draft, above the phone's navigation. */
export function SettingsSave({
  dirty,
  saving,
  error,
}: {
  dirty: boolean;
  saving: boolean;
  error?: unknown;
}) {
  const { t } = useTranslation();
  if (!dirty && !saving && !error) return null;
  return (
    <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 space-y-2 border-t border-border bg-background py-3 xl:bottom-0">
      <ErrorAlert error={error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t('configurations.unsaved')}</p>
        <Button type="submit" disabled={saving || !dirty}>
          {t(saving ? 'common.saving' : 'common.save')}
        </Button>
      </div>
    </div>
  );
}

/** Settings that belong together, displayed as a labelled form section. */
export function SettingGroup({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-2 sm:space-y-3">
      <div className="min-w-0">
        <h2 id={headingId} className="text-lg font-semibold">
          {title}
        </h2>
        {text && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{text}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** What the setting does on the left, and its value on the right. */
export function SettingRow({
  id,
  label,
  hint,
  isWide = false,
  children,
}: {
  /** The id of the control. */
  id: string;
  label: string;
  hint?: string;
  /** For text and long choices, which go below the label on a phone. */
  isWide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={
        isWide
          ? 'flex min-h-12 flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6'
          : 'grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2'
      }
    >
      <div className="min-w-0 space-y-0.5">
        <Label htmlFor={id} className="font-semibold wrap-anywhere">
          {label}
        </Label>
        {hint && <p className="text-sm wrap-anywhere text-muted-foreground">{hint}</p>}
      </div>
      <div className={isWide ? 'min-w-0 sm:w-1/2 sm:max-w-72 sm:shrink-0' : 'shrink-0'}>
        {children}
      </div>
    </div>
  );
}
