import { useTranslation } from 'react-i18next';
import { ApiError } from './apiError';

/** Translated text for a failed request; falls back to the message sent by the server. */
export function useErrorMessage(): (error: unknown) => string {
  const { t, i18n } = useTranslation();
  return (error) => {
    if (error instanceof ApiError) {
      const key = `errors.${error.code}`;
      return i18n.exists(key) ? t(key) : error.message;
    }
    return t('errors.NETWORK');
  };
}
