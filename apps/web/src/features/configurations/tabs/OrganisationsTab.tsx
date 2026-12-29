import { calculateVotingWeights, type NationalOrganisationDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorAlert } from '@/components/ui/error-alert';
import { FileButton } from '@/components/ui/file-button';
import { Rows } from '@/components/ui/rows';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { apiUrl } from '@/lib/basePath';
import { formatShare } from '@/lib/formatShare';
import { useNationalOrganisations } from '@/lib/nationalOrganisations';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { OrganisationDialog } from '../OrganisationDialog';
import {
  useDeleteOrganisation,
  useImportOrganisations,
  useUpdateOrganisationValues,
} from '../queries';
import { type Draft, OrganisationCells } from './OrganisationCells';

const savedValues = (row: NationalOrganisationDto): Draft => ({
  sectionCount: String(row.sectionCount),
  hasVotingRight: row.hasVotingRight,
});

/** The numbers that somebody types, and what they do to the weights before they are saved. */
function useDrafts(rows: NationalOrganisationDto[]) {
  const { equalVoteShare } = usePublicConfig().config;
  const { markChanged, markSaved } = useUnsavedGuard();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const valuesOf = (row: NationalOrganisationDto) => drafts[row.id] ?? savedValues(row);
  const changedRows = rows.filter((row) => {
    const values = valuesOf(row);
    return (
      values.sectionCount !== String(row.sectionCount) ||
      values.hasVotingRight !== row.hasVotingRight
    );
  });

  const { rows: weights, totalWeight } = calculateVotingWeights(
    rows.map((row) => {
      const { sectionCount, hasVotingRight } = valuesOf(row);
      return { ...row, sectionCount: Number(sectionCount), hasVotingRight };
    }),
    equalVoteShare,
  );
  const isPossible = rows.every((row) => /^\d+$/.test(valuesOf(row).sectionCount));

  const change = (row: NationalOrganisationDto, patch: Partial<Draft>) => {
    markChanged();
    setDrafts((prev) => ({
      ...prev,
      [row.id]: { ...(prev[row.id] ?? savedValues(row)), ...patch },
    }));
  };
  const discard = () => {
    setDrafts({});
    markSaved();
  };
  const shareOf = (row: NationalOrganisationDto) =>
    isPossible ? formatShare(weights[rows.indexOf(row)]?.weight ?? 0, totalWeight) : '–';
  return { valuesOf, changedRows, shareOf, change, discard };
}

export function OrganisationsTab() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const list = useNationalOrganisations();
  const updateValues = useUpdateOrganisationValues();
  const importFile = useImportOrganisations();
  const deleteOrganisation = useDeleteOrganisation();
  const [editing, setEditing] = useState<NationalOrganisationDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<NationalOrganisationDto | null>(null);

  const rows = list.data?.organisations ?? [];
  const { valuesOf, changedRows, shareOf, change, discard } = useDrafts(rows);
  const save = (event: FormEvent) => {
    event.preventDefault();
    updateValues.mutate(
      {
        organisations: changedRows.map((row) => {
          const { sectionCount, hasVotingRight } = valuesOf(row);
          return { id: row.id, sectionCount: Number(sectionCount), hasVotingRight };
        }),
      },
      {
        onSuccess: () => {
          discard();
          notify(t('configurations.organisations.saved'), 'success');
        },
      },
    );
  };
  const upload = (file: File) =>
    importFile.mutate(file, {
      onSuccess: () => notify(t('configurations.organisations.imported'), 'success'),
    });
  const error = list.error ?? updateValues.error ?? importFile.error;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {rows.length > 0 && (
          <Link
            to="/voting/weights"
            className={buttonVariants({ variant: 'link', className: 'text-left' })}
          >
            {t('configurations.organisations.publishLink')}
          </Link>
        )}
        <ListActions
          isUnsaved={changedRows.length > 0}
          isImporting={importFile.isPending}
          onImport={upload}
          onAdd={() => setEditing('new')}
        />
      </div>

      <form onSubmit={save} className="space-y-4">
        <ErrorAlert error={error} />
        {list.isLoading && <Skeleton className="h-40 w-full" />}
        {list.data && rows.length === 0 && (
          <EmptyState>{t('configurations.organisations.empty')}</EmptyState>
        )}
        {rows.length > 0 && (
          <Rows
            items={rows}
            names={[
              t('columns.organisation'),
              t('configurations.organisations.sections'),
              t('configurations.organisations.votingRight'),
              t('configurations.organisations.weight'),
              '',
            ]}
            columns="lg:grid-cols-[minmax(0,1fr)_7rem_7rem_6rem_6rem]"
          >
            {(row) => (
              <OrganisationCells
                row={row}
                values={valuesOf(row)}
                share={shareOf(row)}
                onChange={(patch) => change(row, patch)}
                onEdit={() => setEditing(row)}
                onDelete={() => setDeleting(row)}
              />
            )}
          </Rows>
        )}
        {rows.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            <Button type="submit" disabled={changedRows.length === 0 || updateValues.isPending}>
              {t('common.save')}
            </Button>
            {changedRows.length > 0 && (
              <Button variant="outline" onClick={discard}>
                {t('configurations.organisations.discard')}
              </Button>
            )}
          </div>
        )}
      </form>

      {editing && (
        <OrganisationDialog
          organisation={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <DeleteDialog
          title={t('configurations.organisations.deleteTitle')}
          description={t('configurations.organisations.deleteText', { name: deleting.name })}
          onDelete={() => deleteOrganisation.mutateAsync(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function ListActions({
  isUnsaved,
  isImporting,
  onImport,
  onAdd,
}: {
  isUnsaved: boolean;
  isImporting: boolean;
  onImport: (file: File) => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="ml-auto flex flex-wrap gap-2">
      <a
        className={buttonVariants({ variant: 'outline' })}
        href={apiUrl('/national-organisations/export')}
        download
      >
        {t('configurations.organisations.export')}
      </a>
      <FileButton
        variant="outline"
        // An import would silently mix with values that are not saved yet.
        disabled={isImporting || isUnsaved}
        inputLabel={t('configurations.organisations.import')}
        accept=".xlsx,.csv"
        onChoose={([file]) => onImport(file)}
      >
        {t('configurations.organisations.import')}
      </FileButton>
      <Button onClick={onAdd}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('configurations.organisations.add')}
      </Button>
    </div>
  );
}
