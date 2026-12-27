import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { getVisibleNavItems } from './navRegistry';

/** Takes the place of a page that cannot open: what is wrong, why, and always a way on. */
export function PageProblem({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  /** What somebody can do about it, before the way back. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { config } = usePublicConfig();
  const menu = user ? getVisibleNavItems(config, user) : [];
  const section = menu.find(({ path }) => pathname.startsWith(`${path}/`));
  return (
    <div role="alert" className="mx-auto max-w-3xl space-y-4 py-6">
      <PageHeader title={title} />
      <p>{text}</p>
      <div className="flex flex-wrap gap-2">
        {children}
        {section && (
          <Link to={section.path} className={buttonVariants()}>
            {t('common.goTo', { place: t(section.labelKey) })}
          </Link>
        )}
        <Link to="/dashboard" className={buttonVariants({ variant: 'outline' })}>
          {t('common.goTo', { place: t('nav.dashboard') })}
        </Link>
      </div>
    </div>
  );
}

/** For an address that this app does not have, such as a link with a typing mistake. */
export function UnknownPage() {
  const { t } = useTranslation();
  return <PageProblem title={t('common.unknownPageTitle')} text={t('common.unknownPageText')} />;
}
