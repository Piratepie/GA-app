import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';

/** The short codes are in the address that the sign-in page is opened with. */
export const RESTRICTED_CODES: readonly string[] = ['LOGIN_RESTRICTED', 'restricted'];

const EXPLANATIONS: Partial<Record<string, ParseKeys>> = {
  CAS_VALIDATION_FAILED: 'auth.errorCasFailed',
  cas_failed: 'auth.errorCasFailed',
  CAS_UNAVAILABLE: 'auth.errorCasUnavailable',
  OAUTH_FAILED: 'auth.errorOAuthFailed',
  OAUTH_UNAVAILABLE: 'auth.errorOAuthUnavailable',
  OAUTH_EMAIL_UNVERIFIED: 'auth.errorOAuthEmailUnverified',
  OAUTH_ACCOUNT_CONFLICT: 'auth.errorOAuthAccountConflict',
  OAUTH_ORIGIN_UNKNOWN: 'auth.errorOAuthOriginUnknown',
};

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

  const isRestricted = RESTRICTED_CODES.includes(code);
  const title = t(isRestricted ? 'auth.restrictedTitle' : 'auth.errorTitle');
  const description = isRestricted
    ? t('auth.restrictedDescription')
    : t(EXPLANATIONS[code] ?? 'auth.errorGeneric');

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
