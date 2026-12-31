import type { RollCallQrTokenDto } from '@ga-app/shared';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

/** The QR code to scan, and the number to type. Both change all the time. */
export function CheckInCode({
  qr,
  isSmall = false,
}: {
  qr: RollCallQrTokenDto;
  /** In a dialog. The room needs it as large as it gets. */
  isSmall?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        'flex w-full flex-wrap items-center justify-center gap-6',
        !isSmall && 'lg:gap-12',
      )}
    >
      <QRCodeSVG
        value={qr.checkInUrl}
        title={t('voting.rollCall.qrTitle')}
        size={512}
        level="M"
        marginSize={2}
        className={cn(
          'h-auto w-full rounded-xl',
          isSmall ? 'max-w-60' : 'max-h-[60vh] max-w-[60vh]',
        )}
      />
      <p>
        <span className="block text-lg">{t('voting.rollCall.numberNow')}</span>
        <span
          className={cn(
            'block font-bold tabular-nums',
            isSmall ? 'text-5xl' : 'text-6xl xl:text-8xl',
          )}
        >
          {qr.number}
        </span>
      </p>
    </div>
  );
}
