import type { NationalOrganisationDto, RegionDto, SaveRegionInput } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useNationalOrganisations } from '@/lib/nationalOrganisations';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useConfigUsers } from '../api';
import { CheckRow, toggle } from '../CheckRow';
import { ChipListEditor } from '../ChipListEditor';
import { useDeleteRegion, useRegions, useSaveRegion } from '../regionsApi';

/** Which National Organisations belong together, and who may follow their registrations. */
export function RegionsTab() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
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

      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {(list.isLoading || organisationList.isLoading) && <Skeleton className="h-64 w-full" />}
      {regions?.length === 0 && <EmptyState>{t('configurations.regions.empty')}</EmptyState>}
      {regions && organisations && (
        <ul className="grid gap-4 lg:grid-cols-2">
          {regions.map((region) => (
            <li key={region.id}>
              <RegionCard
                region={region}
                organisations={organisations}
                onEdit={() => setEditing(region)}
                onDelete={() => setDeleting(region)}
              />
            </li>
          ))}
        </ul>
      )}

      {editing && regions && organisations && (
        <RegionDialog
          region={editing === 'new' ? null : editing}
          regions={regions}
          organisations={organisations}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('configurations.regions.deleteTitle', { name: deleting?.name })}
        description={t('configurations.regions.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={async () => {
          if (deleting) await deleteRegion.mutateAsync(deleting.id);
          notify(t('configurations.regions.deleted'), 'success');
        }}
        onClose={() => setDeleting(null)}
      />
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

function RegionCard({
  region,
  organisations,
  onEdit,
  onDelete,
}: {
  region: RegionDto;
  organisations: NationalOrganisationDto[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation();
  const inRegion = choicesFrom([region], organisations, i18n.language).filter(({ code }) =>
    region.organisationCodes.includes(code),
  );
  const later = inRegion.filter(({ isInList }) => !isInList);
  const facts = [
    [t('configurations.regions.organisations'), inRegion.filter(({ isInList }) => isInList)],
    ...(later.length > 0 ? [[t('configurations.regions.notInList'), later] as const] : []),
    [t('configurations.regions.coordinators'), region.coordinators],
  ] as const;
  return (
    <Card className="flex h-full flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 pt-2 font-semibold break-words">{region.name}</h2>
        <ActionBar
          isInRow
          label={region.name}
          more={[
            { label: t('common.edit'), onSelect: onEdit },
            { label: t('common.delete'), onSelect: onDelete, isDestructive: true },
          ]}
        />
      </div>
      <dl className="space-y-3 text-sm">
        {facts.map(([label, entries]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words">
              {entries.map(({ name }) => name).join(', ') || t('common.none')}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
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
  const errorMessage = useErrorMessage();
  const saveRegion = useSaveRegion(region?.id ?? null);
  const users = useConfigUsers('');
  const [input, setInput] = useState<SaveRegionInput>({
    name: region?.name ?? '',
    organisationCodes: region?.organisationCodes ?? [],
    coordinatorIds: region?.coordinators.map(({ id }) => id) ?? [],
    updatedAt: region?.updatedAt ?? null,
  });
  const change = (patch: Partial<SaveRegionInput>) => setInput((prev) => ({ ...prev, ...patch }));

  /** Ticking an organisation takes it out of the region it is in now, so say which one. */
  const otherRegionOf = (code: string) =>
    regions.find((other) => other.id !== region?.id && other.organisationCodes.includes(code));

  const save = (event: FormEvent) => {
    event.preventDefault();
    saveRegion.mutate(input, {
      onSuccess: () => {
        notify(t('configurations.regions.saved'), 'success');
        onClose();
      },
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>
          {t(region ? 'configurations.regions.editTitle' : 'configurations.regions.add')}
        </DialogTitle>
        <form className="mt-4 space-y-5" onSubmit={save}>
          <Field id="region-name" label={t('configurations.regions.name')}>
            <Input
              id="region-name"
              value={input.name}
              onChange={(event) => change({ name: event.target.value })}
              required
              maxLength={80}
            />
          </Field>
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
              {choicesFrom(regions, organisations, i18n.language).map(
                ({ code, name, isInList }) => {
                  const other = otherRegionOf(code);
                  const hints = [
                    other && t('configurations.regions.inOther', { name: other.name }),
                    !isInList && t('configurations.regions.notInList'),
                  ];
                  return (
                    <CheckRow
                      key={code}
                      label={name}
                      hint={hints.filter(Boolean).join('. ')}
                      checked={input.organisationCodes.includes(code)}
                      onChange={() =>
                        change({ organisationCodes: toggle(input.organisationCodes, code) })
                      }
                    />
                  );
                },
              )}
            </div>
          </fieldset>
          {saveRegion.error && <Alert variant="error">{errorMessage(saveRegion.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={saveRegion.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
