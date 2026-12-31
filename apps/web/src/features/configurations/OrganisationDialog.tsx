import { MAX_SECTIONS_PER_ORGANISATION, type NationalOrganisationDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/ui/field';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useSaveOrganisation } from './queries';

export function OrganisationDialog({
  organisation,
  onClose,
}: {
  /** Null for a new one. */
  organisation: NationalOrganisationDto | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const saveOrganisation = useSaveOrganisation(organisation?.id ?? null);
  const [hasVotingRight, setHasVotingRight] = useState(organisation?.hasVotingRight ?? true);

  const save = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    return saveOrganisation.mutateAsync({
      code: String(data.get('code')),
      name: String(data.get('name')),
      sectionCount: Number(data.get('sectionCount')),
      hasVotingRight,
    });
  };

  return (
    <FormDialog
      title={t(
        organisation ? 'configurations.organisations.edit' : 'configurations.organisations.add',
      )}
      className="max-w-md"
      submitLabel={t(organisation ? 'common.save' : 'common.add')}
      onSubmit={save}
      onClose={onClose}
    >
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
    </FormDialog>
  );
}
