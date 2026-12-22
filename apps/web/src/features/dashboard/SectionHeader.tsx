import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';

export function SectionHeader({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="text-xl font-bold">
        {title}
      </h2>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <Button size="sm" aria-label={label} onClick={onClick}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('dashboard.add')}
    </Button>
  );
}

/** Chooses between what is current and everything of one year. */
export function YearSelect({
  label,
  currentLabel,
  years,
  value,
  onChange,
}: {
  label: string;
  currentLabel: string;
  years: readonly number[];
  value: string;
  onChange: (year: string) => void;
}) {
  return (
    <Select
      className="w-auto"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{currentLabel}</option>
      {years.map((year) => (
        <option key={year} value={year}>
          {year}
        </option>
      ))}
    </Select>
  );
}
