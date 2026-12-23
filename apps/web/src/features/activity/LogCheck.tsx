import type { ActivityCheckDto } from '@ga-app/shared';
import { ShieldCheck } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/lib/dates';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useCheckActivity } from './api';

/** Lets anybody who can read the log find out for themselves whether somebody tampered with it. */
export function LogCheck() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const check = useCheckActivity();
  const [saved, setSaved] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    check.mutate(saved.trim());
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('activity.check.title')}</CardTitle>
        <CardDescription>{t('activity.check.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Field id="activity-fingerprint" label={t('activity.check.saved')}>
              <Input
                id="activity-fingerprint"
                value={saved}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setSaved(event.target.value)}
              />
            </Field>
          </div>
          <Button type="submit" disabled={check.isPending}>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {t('activity.check.start')}
          </Button>
        </form>
        {check.error && <Alert variant="error">{errorMessage(check.error)}</Alert>}
        {check.data && <Result result={check.data} asked={check.variables !== ''} />}
      </CardContent>
    </Card>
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
