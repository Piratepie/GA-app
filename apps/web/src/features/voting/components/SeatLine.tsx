import { Trans, useTranslation } from 'react-i18next';

/** Whose vote somebody casts. In the green band of the app before this one. */
export function SeatLine({
  label,
  share,
}: {
  label: string;
  /** Its part of all votes. Null when every seat has one vote. */
  share: string | null;
}) {
  const { t } = useTranslation();
  return (
    <p className="rounded-control bg-esn-green px-4 py-3 text-black wrap-anywhere">
      <Trans i18nKey="voting.votingAsSeat" values={{ seat: label }} components={{ seat: <b /> }} />
      {share !== null && ` · ${t('voting.shareOfAll', { share })}`}
    </p>
  );
}
