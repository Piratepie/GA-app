import {
  calculateVotingWeights,
  MAX_SECTIONS_PER_ORGANISATION,
  type NationalOrganisationDto,
} from '@ga-app/shared';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { apiUrl } from '@/lib/basePath';
import { formatShare } from '@/lib/formatShare';
import { useNationalOrganisations } from '@/lib/nationalOrganisations';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { OrganisationDialog } from '../OrganisationDialog';
import {
  useDeleteOrganisation,
  useImportOrganisations,
  useUpdateOrganisationValues,
} from '../organisationsApi';

/** What somebody typed but did not save yet. The number is text, so that it can be empty. */
interface Draft {
  sectionCount: string;
  hasVotingRight: boolean;
}

const savedValues = (row: NationalOrganisationDto): Draft => ({
  sectionCount: String(row.sectionCount),
  hasVotingRight: row.hasVotingRight,
});

export function OrganisationsTab() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const { markChanged, markSaved } = useUnsavedGuard();
  const list = useNationalOrganisations();
  const updateValues = useUpdateOrganisationValues();
  const importFile = useImportOrganisations();
  const deleteOrganisation = useDeleteOrganisation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [editing, setEditing] = useState<NationalOrganisationDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<NationalOrganisationDto | null>(null);

  const rows = list.data?.organisations ?? [];
  const valuesOf = (row: NationalOrganisationDto) => drafts[row.id] ?? savedValues(row);
  const changedRows = rows.filter((row) => {
    const values = valuesOf(row);
    return (
      values.sectionCount !== String(row.sectionCount) ||
      values.hasVotingRight !== row.hasVotingRight
    );
  });

  // Follows what somebody types, so that they see at once what it does to the weights.
  const { rows: weights, totalWeight } = calculateVotingWeights(
    rows.map((row) => {
      const { sectionCount, hasVotingRight } = valuesOf(row);
      return { ...row, sectionCount: Number(sectionCount), hasVotingRight };
    }),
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
    <Card>
      <CardHeader className="flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="space-y-1">
          <CardTitle>{t('configurations.organisations.title')}</CardTitle>
          <CardDescription>{t('configurations.organisations.description')}</CardDescription>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.csv"
            className="hidden"
            aria-label={t('configurations.organisations.import')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) upload(file);
            }}
          />
          <a
            className={buttonVariants({ variant: 'outline' })}
            href={apiUrl('/national-organisations/export')}
            download
          >
            {t('configurations.organisations.export')}
          </a>
          <Button
            variant="outline"
            // An import would silently mix with values that are not saved yet.
            disabled={importFile.isPending || changedRows.length > 0}
            onClick={() => fileInput.current?.click()}
          >
            {t('configurations.organisations.import')}
          </Button>
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('configurations.organisations.add')}
          </Button>
        </div>
      </CardHeader>

      <form onSubmit={save}>
        <CardContent className="space-y-4">
          {rows.length > 0 && (
            <p className="text-sm">
              <Link to="/voting/weights" className="underline">
                {t('configurations.organisations.publishLink')}
              </Link>
            </p>
          )}
          {error && <Alert variant="error">{errorMessage(error)}</Alert>}
          {list.isLoading && <Skeleton className="h-40 w-full" />}
          {list.data && rows.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t('configurations.organisations.empty')}
            </p>
          )}
          {rows.length > 0 && (
            <ul className="divide-y divide-border">
              {rows.map((row, index) => (
                <OrganisationRow
                  key={row.id}
                  row={row}
                  values={valuesOf(row)}
                  share={isPossible ? formatShare(weights[index]?.weight ?? 0, totalWeight) : '–'}
                  onChange={(patch) => change(row, patch)}
                  onEdit={() => setEditing(row)}
                  onDelete={() => setDeleting(row)}
                />
              ))}
            </ul>
          )}
        </CardContent>
        {rows.length > 0 && (
          <CardFooter className="flex-wrap gap-2">
            <Button type="submit" disabled={changedRows.length === 0 || updateValues.isPending}>
              {t('common.save')}
            </Button>
            {changedRows.length > 0 && (
              <Button variant="outline" onClick={discard}>
                {t('configurations.organisations.discard')}
              </Button>
            )}
          </CardFooter>
        )}
      </form>

      {editing && (
        <OrganisationDialog
          organisation={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('configurations.organisations.deleteTitle')}
        description={t('configurations.organisations.deleteText', { name: deleting?.name ?? '' })}
        confirmLabel={t('common.delete')}
        destructive
        onConfirm={() => deleteOrganisation.mutateAsync(deleting?.id ?? '')}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}

function OrganisationRow({
  row,
  values,
  share,
  onChange,
  onEdit,
  onDelete,
}: {
  row: NationalOrganisationDto;
  values: Draft;
  /** Its part of all votes. */
  share: string;
  onChange: (patch: Partial<Draft>) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
      <p className="min-w-0 font-medium break-words text-foreground">
        {row.name} <span className="font-normal text-muted-foreground">({row.code})</span>
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2 text-sm">
          <label htmlFor={`sections-${row.id}`}>
            {t('configurations.organisations.sections')}
            <span className="sr-only"> {row.name}</span>
          </label>
          <Input
            id={`sections-${row.id}`}
            type="number"
            inputMode="numeric"
            required
            min={0}
            max={MAX_SECTIONS_PER_ORGANISATION}
            value={values.sectionCount}
            onChange={(event) => onChange({ sectionCount: event.target.value })}
            className="w-24"
          />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Switch
            id={`voting-right-${row.id}`}
            checked={values.hasVotingRight}
            onCheckedChange={(hasVotingRight) => onChange({ hasVotingRight })}
          />
          <label htmlFor={`voting-right-${row.id}`}>
            {t('configurations.organisations.votingRight')}
            <span className="sr-only"> {row.name}</span>
          </label>
        </div>
        <p className="text-sm tabular-nums lg:w-32 lg:text-right">
          <span className="text-muted-foreground">{t('configurations.organisations.weight')}</span>{' '}
          <strong>{share}</strong>
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label={`${t('common.edit')} ${row.name}`}
            onClick={onEdit}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={`${t('common.delete')} ${row.name}`}
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </li>
  );
}
