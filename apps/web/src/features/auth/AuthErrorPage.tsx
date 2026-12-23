import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { CoverBand } from '@/components/layout/CoverBand';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { EsnBrandMark } from '@/components/ui/EsnBrandMark';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AuthErrorAlert } from './AuthErrorAlert';

export function AuthErrorPage({ defaultCode = 'ERROR' }: { defaultCode?: string }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [searchParams] = useSearchParams();
  const code = searchParams.get('code') ?? searchParams.get('error') ?? defaultCode;

  const isRestricted = code === 'LOGIN_RESTRICTED' || code === 'restricted';

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <CoverBand />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <Card>
          <CardHeader className="items-center text-center">
            <EsnBrandMark className="m-3 h-14 w-14" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {isRestricted ? t('auth.restrictedTitle') : t('auth.errorTitle')}
            </h1>
          </CardHeader>
          <CardContent className="space-y-5">
            <AuthErrorAlert code={code} supportEmail={config.supportEmail} />
            <Link to="/auth" className={`${buttonVariants({ variant: 'default' })} w-full`}>
              {t('common.backToLogin')}
            </Link>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
