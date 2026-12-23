import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AuthErrorAlert } from './AuthErrorAlert';
import { AuthLayout } from './AuthLayout';

export function AuthErrorPage({ defaultCode = 'ERROR' }: { defaultCode?: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [searchParams] = useSearchParams();
  const code = searchParams.get('code') ?? searchParams.get('error') ?? defaultCode;

  const isRestricted = code === 'LOGIN_RESTRICTED' || code === 'restricted';

  return (
    <AuthLayout>
      <h1 className="text-4xl font-bold sm:text-5xl">
        {isRestricted ? t('auth.restrictedTitle') : t('auth.errorTitle')}
      </h1>
      <div className="mt-8">
        <AuthErrorAlert code={code} supportEmail={config.supportEmail} showTitle={false} />
      </div>
      <Link
        to="/auth"
        className={cn(buttonVariants({ variant: 'default', size: 'lg' }), 'mt-8 w-full')}
      >
        {t('common.backToLogin')}
      </Link>
    </AuthLayout>
  );
}
