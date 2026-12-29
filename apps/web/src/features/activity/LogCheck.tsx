import type { ActivityCheckDto } from '@ga-app/shared';
import { ShieldCheck } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DetailDialog } from '@/components/ui/detail-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { TextField } from '@/components/ui/fields';
import { formatDateTime } from '@/lib/dates';
import { useCheckActivity } from './queries';

/** Lets anybody who can read the log find out for themselves whether somebody tampered with it. */
export function LogCheck() {
  const { t } = useTranslation();
  return (
    <DetailDialog title={t('activity.check.title')} description={t('activity.check.description')}>
      <LogCheckForm />
    </DetailDialog>
  );
}

function LogCheckForm() {
  const { t } = useTranslation();
  const check = useCheckActivity();
  const [saved, setSaved] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    check.mutate(saved.trim());
  };

  return (
    <>
      <form onSubmit={submit} className="space-y-3">
        <TextField
          id="activity-fingerprint"
          label={t('activity.check.saved')}
          value={saved}
          autoComplete="off"
          spellCheck={false}
          onChange={setSaved}
        />
        <Button type="submit" disabled={check.isPending}>
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          {t('activity.check.start')}
        </Button>
      </form>
      <ErrorAlert error={check.error} />
      {check.data && <Result result={check.data} asked={check.variables !== ''} />}
    </>
  );
}

function Result({ result, asked }: { result: ActivityCheckDto; asked: boolean }) {
  const { t } = useTranslation();
  if (!result.isIntact) {
    return (
      <Alert variant="error" title={t('activity.check.brokenTitle')}>
        {t('activity.check.broken', { number: result.brokenAt })}
      </Alert>
    );
  }
  return (
    <>
      {asked && !result.match && (
        <Alert variant="error" title={t('activity.check.notFoundTitle')}>
          {t('activity.check.notFound')}
        </Alert>
      )}
      <Alert variant="success" title={t('activity.check.intact', { count: result.entries })}>
        {result.match && (
          <p>
            {t('activity.check.found', {
              number: result.match.seq,
              time: formatDateTime(result.match.at),
            })}
          </p>
        )}
        <p>{t('activity.check.fingerprint')}</p>
        <code className="break-all select-all">{result.fingerprint}</code>
      </Alert>
    </>
  );
}
