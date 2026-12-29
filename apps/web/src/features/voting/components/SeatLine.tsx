import { useTranslation } from 'react-i18next';

/** Whose vote somebody casts, for who has one seat. */
export function SeatLine({
  label,
  weight,
}: {
  label: string;
  /** Null when every seat has one vote. */
  weight: number | null;
}) {
  const { t } = useTranslation();
  return (
    <p className="font-semibold wrap-anywhere">
      {t('voting.votingAs', { seat: label })}
      {weight !== null && ` · ${t('voting.weight', { count: weight })}`}
    </p>
  );
}
