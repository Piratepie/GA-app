import type { DelegationDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useSignDelegation } from './api';

/** The legal representative reads what they sign, and types their name under it. */
export function SignButton({
  delegation,
  statement,
}: {
  delegation: DelegationDto;
  statement: string;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const sign = useSignDelegation(delegation.id);
  const [isOpen, setIsOpen] = useState(false);
  const [isLegalRepresentative, setIsLegalRepresentative] = useState(false);
  const [name, setName] = useState('');
  const organisation = delegation.organisation.name;

  return (
    <>
      <Button
        aria-label={`${t('delegations.signature.open')}: ${organisation}`}
        onClick={() => setIsOpen(true)}
      >
        {t('delegations.signature.open')}
      </Button>
      <ConfirmDialog
        open={isOpen}
        title={t('delegations.signature.title', { name: organisation })}
        description={t('delegations.signature.description')}
        confirmLabel={t('delegations.signature.open')}
        disabled={!isLegalRepresentative || !name.trim()}
        onConfirm={async () => {
          await sign.mutateAsync({ statement, isLegalRepresentative: true, name });
          notify(t('delegations.signature.done'), 'success');
        }}
        onClose={() => setIsOpen(false)}
      >
        <div className="mt-4 space-y-4">
          <p className="rounded-lg border border-border p-4 text-sm break-words whitespace-pre-line">
            {statement}
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-primary"
              checked={isLegalRepresentative}
              onChange={(event) => setIsLegalRepresentative(event.target.checked)}
            />
            {t('delegations.signature.legalRepresentative', { name: organisation })}
          </label>
          <Field id="signature-name" label={t('delegations.signature.name')}>
            <Input
              id="signature-name"
              autoComplete="name"
              maxLength={200}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
        </div>
      </ConfirmDialog>
    </>
  );
}
