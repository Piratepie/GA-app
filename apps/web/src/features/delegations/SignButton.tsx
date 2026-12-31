import type { DelegationDto } from '@ga-app/shared';
import { Signature } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/fields';
import { useToast } from '@/components/ui/toast';
import { useSignDelegation } from './queries';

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
  // As it was when the dialog opened: nobody may sign a text that changed while they read it.
  const [shown, setShown] = useState<string | null>(null);
  const [isLegalRepresentative, setIsLegalRepresentative] = useState(false);
  const [name, setName] = useState('');
  const organisation = delegation.organisation.name;
  const open = () => {
    setShown(statement);
    setIsLegalRepresentative(false);
    setName('');
  };

  return (
    <>
      <Button aria-label={`${t('delegations.signature.open')}: ${organisation}`} onClick={open}>
        {t('delegations.signature.open')}
        <Signature className="size-4" aria-hidden="true" />
      </Button>
      <ConfirmDialog
        open={shown !== null}
        title={t('delegations.signature.title', { name: organisation })}
        description={t('delegations.signature.description')}
        confirmLabel={t('delegations.signature.open')}
        disabled={!isLegalRepresentative || !name.trim()}
        onConfirm={async () => {
          await sign.mutateAsync({ statement: shown ?? '', isLegalRepresentative: true, name });
          notify(t('delegations.signature.done'), 'success');
        }}
        onClose={() => setShown(null)}
      >
        <div className="mt-4 space-y-4">
          <p className="rounded-lg border border-border p-4 text-sm break-words whitespace-pre-line">
            {shown}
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
          <TextField
            id="signature-name"
            label={t('delegations.signature.name')}
            autoComplete="name"
            maxLength={200}
            value={name}
            onChange={setName}
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
