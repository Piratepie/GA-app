import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CoverBand } from '@/components/layout/CoverBand';
import { EsnBrandMark } from '@/components/ui/EsnBrandMark';
import { usePublicConfig } from '@/lib/PublicConfigContext';

const FOOTER_LINK =
  'inline-flex min-h-11 items-center font-medium text-esn-cyan-text underline-offset-4 hover:underline';

/** The page around signing in: the logo, one column of text and the five colours as on a cover. */
export function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { config, getLogoUrl } = usePublicConfig();
  const logoUrl = getLogoUrl(false, true);

  return (
    <div className="flex min-h-svh flex-col bg-background sm:pr-4 lg:pr-[25vw]">
      <CoverBand wide />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-6 py-10">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={config.appTitle}
            className="h-20 w-auto max-w-full self-start object-contain"
          />
        ) : (
          <EsnBrandMark className="h-20 w-20" />
        )}
        <div className="mt-8">{children}</div>
      </main>
      <footer className="mx-auto flex w-full max-w-lg flex-wrap items-center gap-x-6 px-6 pb-6 text-sm text-muted-foreground">
        {config.legalEntityName && <span>{config.legalEntityName}</span>}
        {config.supportEmail && (
          <a href={`mailto:${config.supportEmail}`} className={FOOTER_LINK}>
            {t('auth.contactSupport')}
          </a>
        )}
        {config.privacyPolicyUrl && (
          <a
            href={config.privacyPolicyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={FOOTER_LINK}
          >
            {t('auth.privacyPolicy')}
          </a>
        )}
        <Link to="/legal" className={FOOTER_LINK}>
          {t('nav.legal')}
        </Link>
      </footer>
    </div>
  );
}
