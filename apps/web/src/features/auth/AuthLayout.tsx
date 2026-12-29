import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { AppLogo } from '@/components/layout/AppLogo';
import { CoverBand } from '@/components/layout/CoverBand';
import { PageHeader } from '@/components/layout/PageHeader';
import { usePublicConfig } from '@/lib/PublicConfigContext';

const FOOTER_LINK =
  'inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline';

/** A cover for the assembly, paired with a separate space for the sign-in task. */
export function AuthLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();

  return (
    <div className="flex min-h-svh flex-col bg-workspace sm:pr-4">
      <CoverBand />
      <main className="grid min-w-0 flex-1 content-start md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:content-stretch">
        <div className="flex min-w-0 flex-col justify-between gap-3 bg-rail px-4 py-5 text-rail-foreground sm:px-10 md:gap-24 md:px-[clamp(2rem,6vw,7rem)] md:py-14">
          <div className="flex items-start md:min-h-28 md:border-b md:border-white/20 md:pb-5">
            <AppLogo
              isOnDark
              className="h-10 w-auto max-w-[min(100%,14rem)] object-left md:h-20"
              starClassName="size-9 md:size-16"
            />
          </div>
          <div className="max-w-2xl md:pb-10 [&_h1]:font-display [&_h1]:text-[clamp(2rem,5vw,5.25rem)] [&_h1]:leading-[1.05] [&_h1]:text-rail-foreground [&_p]:text-base [&_p]:leading-relaxed [&_p]:text-rail-muted md:[&_p]:mt-3">
            <PageHeader title={title} intro={intro} />
          </div>
        </div>
        <div className="flex min-w-0 items-center justify-center px-4 py-5 sm:px-10 md:py-16">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
      <footer className="flex w-full flex-wrap items-center gap-x-4 border-t border-border bg-background px-4 py-2 text-sm text-muted-foreground sm:gap-x-6 sm:px-10 md:px-[clamp(2rem,6vw,7rem)]">
        {config.legalEntityName && (
          <span className="mr-auto wrap-anywhere">{config.legalEntityName}</span>
        )}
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
