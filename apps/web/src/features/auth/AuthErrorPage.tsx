import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AuthErrorAlert, RESTRICTED_CODES } from './AuthErrorAlert';
import { AuthLayout } from './AuthLayout';

export function AuthErrorPage({ defaultCode = 'ERROR' }: { defaultCode?: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [searchParams] = useSearchParams();
  const code = searchParams.get('code') ?? searchParams.get('error') ?? defaultCode;

  const isRestricted = RESTRICTED_CODES.includes(code);

  return (
    <AuthLayout title={t(isRestricted ? 'auth.restrictedTitle' : 'auth.errorTitle')}>
      <div className="space-y-5">
        <AuthErrorAlert code={code} supportEmail={config.supportEmail} showTitle={false} />
        <Link to="/auth" className={buttonVariants()}>
          {t('common.backToLogin')}
        </Link>
      </div>
    </AuthLayout>
  );
}
