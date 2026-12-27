import { EsnBrandMark } from '@/components/ui/EsnBrandMark';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useTheme } from '@/lib/theme';

/** The logo that the organisation uploaded, or else the ESN star. */
export function AppLogo({
  className,
  starClassName,
  isOnDark = false,
}: {
  className: string;
  starClassName: string;
  /** On a page that is dark whatever the device says. */
  isOnDark?: boolean;
}) {
  const { config, getLogoUrl } = usePublicConfig();
  const theme = useTheme();
  const isDark = isOnDark || theme.isDark;
  const darkLogoUrl = isDark ? getLogoUrl(true) : null;
  const logoUrl = darkLogoUrl ?? getLogoUrl();

  if (!logoUrl) return <EsnBrandMark className={starClassName} />;
  return (
    <img
      src={logoUrl}
      alt={config.appTitle}
      // Without a logo for dark mode, the usual one gets the white background it was made for.
      className={cn(
        'object-contain',
        isDark && !darkLogoUrl && 'rounded-lg bg-white p-1',
        className,
      )}
    />
  );
}
