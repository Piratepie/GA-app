import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useCheckIn } from './api';

/** Opened by scanning the roll call QR code with the phone's camera. */
export function CheckInPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const errorMessage = useErrorMessage();
  const { mutate, data, error } = useCheckIn(id);
  const submittedToken = useRef<string | null>(null);

  useEffect(() => {
    if (!token || submittedToken.current === token) return;
    submittedToken.current = token;
    mutate(token);
  }, [token, mutate]);

  return (
    <div className="mx-auto max-w-md space-y-5">
      <h1 className="text-2xl font-bold tracking-tight text-foreground">
        {t('voting.rollCall.checkInTitle')}
      </h1>
      {!token && <Alert variant="error">{t('voting.rollCall.scanToCheckIn')}</Alert>}
      {token && !data && !error && <Skeleton className="h-20 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data && (
        <Alert variant="success" title={t('voting.rollCall.youArePresent')}>
          {data.seats.join(', ')}
        </Alert>
      )}
      <Link to={`/voting/${id}`} className={buttonVariants({ variant: 'outline' })}>
        {t('voting.rollCall.openSession')}
      </Link>
    </div>
  );
}
