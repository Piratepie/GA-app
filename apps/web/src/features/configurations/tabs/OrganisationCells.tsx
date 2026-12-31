import { MAX_SECTIONS_PER_ORGANISATION, type NationalOrganisationDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { EditButton } from '@/components/ui/edit-button';
import { Input } from '@/components/ui/input';
import { RowActions, RowTitle } from '@/components/ui/rows';
import { Switch } from '@/components/ui/switch';
import { SettingDelete } from '../SettingRows';

/** What somebody typed but did not save yet. The number is text, so that it can be empty. */
export interface Draft {
  sectionCount: string;
  hasVotingRight: boolean;
}

export function OrganisationCells({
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
    <>
      <RowTitle>{`${row.name} (${row.code})`}</RowTitle>
      <div className="flex items-center gap-2 text-sm">
        <label htmlFor={`sections-${row.id}`} className="lg:sr-only">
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
          className="w-20"
        />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <Switch
          id={`voting-right-${row.id}`}
          checked={values.hasVotingRight}
          onCheckedChange={(hasVotingRight) => onChange({ hasVotingRight })}
        />
        <label htmlFor={`voting-right-${row.id}`} className="lg:sr-only">
          {t('configurations.organisations.votingRight')}
          <span className="sr-only"> {row.name}</span>
        </label>
      </div>
      <p className="text-sm tabular-nums">
        <span className="text-muted-foreground lg:sr-only">
          {t('configurations.organisations.weight')}{' '}
        </span>
        <strong>{share}</strong>
      </p>
      <RowActions>
        <EditButton name={row.name} onClick={onEdit} />
        <SettingDelete name={row.name} onClick={onDelete} />
      </RowActions>
    </>
  );
}
