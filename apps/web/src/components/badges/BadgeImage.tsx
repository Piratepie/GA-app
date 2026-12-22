import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

const FALLBACK = '/badges/NOT_FOUND.svg';

/** Appears once it has loaded, and shows a neutral badge when the picture is missing. */
export function BadgeImage({ url, className }: { url: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const image = new Image();
    image.onload = () => current && setSrc(url);
    image.onerror = () => current && setSrc(FALLBACK);
    image.src = url;
    return () => {
      current = false;
    };
  }, [url]);

  const size = cn('h-20 w-20', className);
  return src ? (
    <img src={src} alt="" className={cn(size, 'object-contain')} />
  ) : (
    <span className={cn(size, 'inline-block')} aria-hidden="true" />
  );
}
