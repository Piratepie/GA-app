import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';

export function AuthErrorAlert({
  code,
  supportEmail,
  showTitle = true,
}: {
  code: string;
  supportEmail?: string;
  /** False where the page already has this title. */
  showTitle?: boolean;
}) {
  const { t } = useTranslation();

  let title = t('auth.errorTitle');
  let description = t('auth.errorGeneric');

  if (code === 'LOGIN_RESTRICTED' || code === 'restricted') {
    title = t('auth.restrictedTitle');
    description = t('auth.restrictedDescription');
  } else if (code === 'CAS_VALIDATION_FAILED' || code === 'cas_failed') {
    description = t('auth.errorCasFailed');
  } else if (code === 'CAS_UNAVAILABLE') {
    description = t('auth.errorCasUnavailable');
  } else if (code === 'OAUTH_FAILED') {
    description = t('auth.errorOAuthFailed');
  } else if (code === 'OAUTH_UNAVAILABLE') {
    description = t('auth.errorOAuthUnavailable');
  } else if (code === 'OAUTH_EMAIL_UNVERIFIED') {
    description = t('auth.errorOAuthEmailUnverified');
  } else if (code === 'OAUTH_ACCOUNT_CONFLICT') {
    description = t('auth.errorOAuthAccountConflict');
  } else if (code === 'OAUTH_ORIGIN_UNKNOWN') {
    description = t('auth.errorOAuthOriginUnknown');
  }

  return (
    <Alert variant="error" title={showTitle ? title : undefined}>
      <p>{description}</p>
      {supportEmail && (
        <p className="mt-2">
          <a
            href={`mailto:${supportEmail}`}
            className="font-semibold text-danger-text underline underline-offset-4 hover:no-underline"
          >
            {t('auth.contactSupport')}: {supportEmail}
          </a>
        </p>
      )}
    </Alert>
  );
}
