import { MAX_SECTIONS_PER_ORGANISATION, type NationalOrganisationDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useSaveOrganisation } from './organisationsApi';

export function OrganisationDialog({
  organisation,
  onClose,
}: {
  /** Null for a new one. */
  organisation: NationalOrganisationDto | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const saveOrganisation = useSaveOrganisation(organisation?.id ?? null);
  const [hasVotingRight, setHasVotingRight] = useState(organisation?.hasVotingRight ?? true);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    saveOrganisation.mutate(
      {
        code: String(data.get('code')),
        name: String(data.get('name')),
        sectionCount: Number(data.get('sectionCount')),
        hasVotingRight,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>
          {t(
            organisation ? 'configurations.organisations.edit' : 'configurations.organisations.add',
          )}
        </DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={save}>
          <Field
            id="organisation-name"
            label={t('configurations.organisations.name')}
            hint={t('configurations.organisations.nameHint')}
          >
            <Input
              id="organisation-name"
              name="name"
              required
              maxLength={100}
              defaultValue={organisation?.name}
            />
          </Field>
          <Field
            id="organisation-code"
            label={t('configurations.organisations.code')}
            hint={t('configurations.organisations.codeHint')}
          >
            <Input
              id="organisation-code"
              name="code"
              required
              pattern="[A-Za-z]{2,4}"
              maxLength={4}
              autoCapitalize="characters"
              autoComplete="off"
              className="uppercase"
              defaultValue={organisation?.code}
            />
          </Field>
          <Field id="organisation-sections" label={t('configurations.organisations.sections')}>
            <Input
              id="organisation-sections"
              name="sectionCount"
              type="number"
              inputMode="numeric"
              required
              min={0}
              max={MAX_SECTIONS_PER_ORGANISATION}
              defaultValue={organisation?.sectionCount}
            />
          </Field>
          <div className="flex min-h-11 items-center gap-3">
            <Switch
              id="organisation-voting-right"
              checked={hasVotingRight}
              onCheckedChange={setHasVotingRight}
            />
            <Label htmlFor="organisation-voting-right">
              {t('configurations.organisations.votingRight')}
            </Label>
          </div>
          {saveOrganisation.error && (
            <Alert variant="error">{errorMessage(saveOrganisation.error)}</Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={saveOrganisation.isPending}>
              {t(organisation ? 'common.save' : 'common.add')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
