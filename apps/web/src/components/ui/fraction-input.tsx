import type { Fraction } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Input } from './input';

/** Two numbers for a part such as 2/3. The label of the field belongs to the first one. */
export function FractionInput({
  id,
  value,
  min = 0,
  max = value.denominator,
  onChange,
}: {
  id: string;
  value: Fraction;
  min?: number;
  /** Of the first number. */
  max?: number;
  onChange: (value: Fraction) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <Input
        id={id}
        type="number"
        className="w-20"
        min={min}
        max={max}
        required
        value={value.numerator}
        onChange={(event) => onChange({ ...value, numerator: event.target.valueAsNumber || 0 })}
      />
      <span aria-hidden="true">/</span>
      <Input
        aria-label={t('common.dividedBy')}
        type="number"
        className="w-20"
        min={1}
        max={100}
        required
        value={value.denominator}
        onChange={(event) => onChange({ ...value, denominator: event.target.valueAsNumber || 0 })}
      />
    </div>
  );
}
