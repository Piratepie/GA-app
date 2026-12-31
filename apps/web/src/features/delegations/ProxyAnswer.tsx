import { ProxyAnswer as Answer, type DelegationDto } from '@ga-app/shared';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-1">
      <div className="min-w-0 flex-1 basis-72 text-sm">
        <p className="font-semibold">{t('delegations.proxyAnswer.asked', { name })}</p>
        <p className="text-muted-foreground">
          {t('delegations.proxyAnswer.explanation', { name })}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          aria-label={`${t('delegations.proxyAnswer.ACCEPTED.button')}: ${name}`}
          onClick={() => open('ACCEPTED')}
        >
          {t('delegations.proxyAnswer.ACCEPTED.button')}
          <Check className="size-4" aria-hidden="true" />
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
    </div>
  );
}
