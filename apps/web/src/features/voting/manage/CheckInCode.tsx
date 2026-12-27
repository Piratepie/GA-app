import type { RollCallQrTokenDto } from '@ga-app/shared';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';

/** The QR code to scan, and the number to type. Both change all the time. */
export function CheckInCode({ qr }: { qr: RollCallQrTokenDto }) {
  const { t } = useTranslation();
  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-6 lg:gap-12">
      <QRCodeSVG
        value={qr.checkInUrl}
        title={t('voting.rollCall.qrTitle')}
        size={512}
        level="M"
        marginSize={2}
        className="h-auto max-h-[60vh] w-full max-w-[60vh] rounded-xl"
      />
      <p>
        <span className="block text-lg">{t('voting.rollCall.numberNow')}</span>
        <span className="block text-6xl font-bold tabular-nums xl:text-8xl">{qr.number}</span>
      </p>
    </div>
  );
}
