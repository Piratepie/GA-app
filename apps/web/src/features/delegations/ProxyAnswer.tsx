import { ProxyAnswer as Answer, type DelegationDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { useAnswerProxy } from './queries';

/** Whoever holds a proxy says whether they want to cast that vote. */
export function ProxyAnswer({ delegation }: { delegation: DelegationDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const send = useAnswerProxy(delegation.id);
  const [answer, setAnswer] = useState<Answer | null>(null);
  // Stays while the dialog closes, so that its text does not change in front of people.
  const [shown, setShown] = useState<Answer>('ACCEPTED');
  const { name } = delegation.organisation;
  const open = (next: Answer) => {
    setShown(next);
    setAnswer(next);
  };

  return (
    <Alert variant="info" title={t('delegations.proxyAnswer.asked', { name })}>
      <p>{t('delegations.proxyAnswer.explanation', { name })}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          aria-label={`${t('delegations.proxyAnswer.ACCEPTED.button')}: ${name}`}
          onClick={() => open('ACCEPTED')}
        >
          {t('delegations.proxyAnswer.ACCEPTED.button')}
        </Button>
        <Button
          variant="outline"
          aria-label={`${t('delegations.proxyAnswer.DECLINED.button')}: ${name}`}
          onClick={() => open('DECLINED')}
        >
          {t('delegations.proxyAnswer.DECLINED.button')}
        </Button>
      </div>
      <ConfirmDialog
        open={answer !== null}
        title={t(`delegations.proxyAnswer.${shown}.title`, { name })}
        description={t(`delegations.proxyAnswer.${shown}.text`, { name })}
        confirmLabel={t(`delegations.proxyAnswer.${shown}.button`)}
        destructive={shown === Answer.DECLINED}
        onConfirm={async () => {
          await send.mutateAsync({ answer: shown });
          notify(t(`delegations.proxyAnswer.${shown}.done`), 'success');
        }}
        onClose={() => setAnswer(null)}
      />
    </Alert>
  );
}
