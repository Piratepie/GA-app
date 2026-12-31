import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { BASE_PATH } from '@/lib/basePath';
import { cn } from '@/lib/cn';

/** A code that opens a page of this app on a phone. `path` is an address in this app. */
export function JoinCode({
  path,
  caption,
  className,
}: {
  path: string;
  /** What people can do once they scan it. */
  caption: string;
  /** Sets the width. */
  className: string;
}) {
  const { t } = useTranslation();
  return (
    <figure className={cn('space-y-2 text-center', className)}>
      {/* Always dark on white, or else some phones cannot read it. */}
      <div className="light overflow-hidden rounded-xl bg-white" data-testid="join-qr">
        <QRCodeSVG
          value={`${window.location.origin}${BASE_PATH}${path}`}
          title={t('common.qrTitle')}
          marginSize={2}
          className="h-auto w-full"
        />
      </div>
      <figcaption className="font-semibold">{caption}</figcaption>
    </figure>
  );
}
