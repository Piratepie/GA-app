import type { NationalOrganisationDto, RegionDto, SaveRegionInput } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorAlert } from '@/components/ui/error-alert';
import { TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { Cell, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useNationalOrganisations } from '@/lib/nationalOrganisations';
import { useDraft } from '@/lib/useDraft';
import { CheckRow, toggle } from '../CheckRow';
import { ChipListEditor } from '../ChipListEditor';
import { useConfigUsers, useDeleteRegion, useRegions, useSaveRegion } from '../queries';
import { SettingDelete } from '../SettingRows';

/** Which National Organisations belong together, and who may follow their registrations. */
export function RegionsTab() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const list = useRegions();
  const organisationList = useNationalOrganisations();
  const deleteRegion = useDeleteRegion();
  const [editing, setEditing] = useState<RegionDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<RegionDto | null>(null);

  const regions = list.data?.regions;
  const organisations = organisationList.data?.organisations;
  const error = list.error ?? organisationList.error;

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t('configurations.regions.description')}
        </p>
        <Button className="shrink-0" onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('configurations.regions.add')}
        </Button>
      </div>

      <ErrorAlert error={error} />
      {(list.isLoading || organisationList.isLoading) && <Skeleton className="h-64 w-full" />}
      {regions?.length === 0 && <EmptyState>{t('configurations.regions.empty')}</EmptyState>}
      {regions && organisations && (
        <Rows
          items={regions}
          names={[
            t('columns.region'),
            t('columns.organisation'),
            t('configurations.regions.coordinators'),
            '',
          ]}
          columns="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,0.8fr)_6rem]"
        >
          {(region) => (
            <>
              <RowTitle>{region.name}</RowTitle>
              <Organisations region={region} organisations={organisations} />
              <Cell>
                {region.coordinators.map(({ name }) => name).join(', ') || t('common.none')}
              </Cell>
              <RowActions>
                <EditButton name={region.name} onClick={() => setEditing(region)} />
                <SettingDelete name={region.name} onClick={() => setDeleting(region)} />
              </RowActions>
            </>
          )}
        </Rows>
      )}

      {editing && regions && organisations && (
        <RegionDialog
          region={editing === 'new' ? null : editing}
          regions={regions}
          organisations={organisations}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <DeleteDialog
          title={t('configurations.regions.deleteTitle', { name: deleting.name })}
          description={t('configurations.regions.deleteText')}
          onDelete={async () => {
            await deleteRegion.mutateAsync(deleting.id);
            notify(t('configurations.regions.deleted'), 'success');
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

/** Every organisation in the list, and the countries in a region that are not in the list yet. */
function choicesFrom(
  regions: RegionDto[],
  organisations: NationalOrganisationDto[],
  language: string,
) {
  const listed = new Set(organisations.map(({ code }) => code));
  const later = regions
    .flatMap(({ organisationCodes }) => organisationCodes)
    .filter((code) => !listed.has(code));
  return [
    ...organisations.map(({ code, name }) => ({ code, name, isInList: true })),
    ...later.map((code) => ({ code, name: countryName(code, language), isInList: false })),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

/** Longer codes are not of a country. */
const countryName = (code: string, language: string) =>
  code.length === 2
    ? `${new Intl.DisplayNames(language, { type: 'region' }).of(code)} (${code})`
    : code;

function Organisations({
  region,
  organisations,
}: {
  region: RegionDto;
  organisations: NationalOrganisationDto[];
}) {
  const { t, i18n } = useTranslation();
  const inRegion = choicesFrom([region], organisations, i18n.language).filter(({ code }) =>
    region.organisationCodes.includes(code),
  );
  const names = (isInList: boolean) =>
    inRegion
      .filter((organisation) => organisation.isInList === isInList)
      .map(({ name }) => name)
      .join(', ');
  const later = names(false);
  return (
    <Cell>
      <p className="text-foreground">{names(true)}</p>
      {later && <p>{t('configurations.regions.later', { names: later })}</p>}
      {inRegion.length === 0 && t('common.none')}
    </Cell>
  );
}

function RegionDialog({
  region,
  regions,
  organisations,
  onClose,
}: {
  /** Null for a new one. */
  region: RegionDto | null;
  regions: RegionDto[];
  organisations: NationalOrganisationDto[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const saveRegion = useSaveRegion(region?.id ?? null);
  const users = useConfigUsers('');
  const [input, change] = useDraft<SaveRegionInput>({
    name: region?.name ?? '',
    organisationCodes: region?.organisationCodes ?? [],
    coordinatorIds: region?.coordinators.map(({ id }) => id) ?? [],
    updatedAt: region?.updatedAt ?? null,
  });

  /** Ticking an organisation takes it out of the region it is in now, so say which one. */
  const otherRegionOf = (code: string) =>
    regions.find((other) => other.id !== region?.id && other.organisationCodes.includes(code));

  const save = async () => {
    await saveRegion.mutateAsync(input);
    notify(t('configurations.regions.saved'), 'success');
  };

  return (
    <FormDialog
      title={t(region ? 'configurations.regions.editTitle' : 'configurations.regions.add')}
      submitLabel={t('common.save')}
      onSubmit={save}
      onClose={onClose}
    >
      <TextField
        id="region-name"
        label={t('configurations.regions.name')}
        value={input.name}
        onChange={(value) => change({ name: value })}
        required
        maxLength={80}
      />
      <ChipListEditor
        label={t('configurations.regions.coordinators')}
        placeholder={t('configurations.access.addUserPlaceholder')}
        items={input.coordinatorIds}
        onChange={(coordinatorIds) => change({ coordinatorIds })}
        suggestions={users.data?.users ?? []}
        normalizeLowercase
      />
      <fieldset>
        <legend className="text-sm font-semibold">
          {t('configurations.regions.organisations')}
        </legend>
        <p className="text-xs text-muted-foreground">
          {t('configurations.regions.organisationsHint')}
        </p>
        <div className="sm:columns-2">
          {choicesFrom(regions, organisations, i18n.language).map(({ code, name }) => {
            const other = otherRegionOf(code);
            return (
              <CheckRow
                key={code}
                label={name}
                hint={other && t('configurations.regions.inOther', { name: other.name })}
                checked={input.organisationCodes.includes(code)}
                onChange={() =>
                  change({ organisationCodes: toggle(input.organisationCodes, code) })
                }
              />
            );
          })}
        </div>
      </fieldset>
    </FormDialog>
  );
}
