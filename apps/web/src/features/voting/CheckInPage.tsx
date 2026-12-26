import { ROLL_CALL_NUMBER_LENGTH } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useCheckIn } from './api';

/** Opened by scanning the roll call QR code with the phone's camera. */
export function CheckInPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const errorMessage = useErrorMessage();
  const { mutate, data, error, isPending } = useCheckIn(id);
  const [number, setNumber] = useState('');
  const mustScanAgain = error instanceof ApiError && error.code === 'INVALID_QR_TOKEN';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutate({ token, number }, { onError: () => setNumber('') });
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <h1 className="text-2xl font-bold tracking-tight text-foreground">
        {t('voting.rollCall.checkInTitle')}
      </h1>
      {!token && <Alert variant="error">{t('voting.rollCall.scanToCheckIn')}</Alert>}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {token && !data && !mustScanAgain && (
        <form onSubmit={submit} className="space-y-4">
          <Field
            id="check-in-number"
            label={t('voting.rollCall.nextNumber')}
            hint={t('voting.rollCall.nextNumberHint')}
          >
            <Input
              id="check-in-number"
              inputMode="numeric"
              autoComplete="off"
              required
              className="text-2xl tracking-widest tabular-nums pointer-coarse:text-2xl"
              value={number}
              onChange={(event) =>
                setNumber(event.target.value.replace(/\D/g, '').slice(0, ROLL_CALL_NUMBER_LENGTH))
              }
            />
          </Field>
          <Button
            type="submit"
            className="w-full"
            disabled={isPending || number.length < ROLL_CALL_NUMBER_LENGTH}
          >
            {t('voting.rollCall.confirmPresent')}
          </Button>
        </form>
      )}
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
