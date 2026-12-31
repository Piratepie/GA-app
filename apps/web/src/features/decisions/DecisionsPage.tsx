import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import {
  DecisionKindSchema,
  type DecisionListDto,
  type DecisionSummaryDto,
  ProposalOutcomeSchema,
} from '@ga-app/shared';
import { Plus, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorAlert } from '@/components/ui/error-alert';
import { SelectField, toOptions, withCurrent } from '@/components/ui/fields';
import { FileButton } from '@/components/ui/file-button';
import { FilterPanel } from '@/components/ui/filter-panel';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Pagination } from '@/components/ui/pagination';
import { Cell, Rows, RowTitle } from '@/components/ui/rows';
import { apiUrl } from '@/lib/basePath';
import { formatDate } from '@/lib/dates';
import { useDebounced } from '@/lib/useDebounced';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { OutcomeBadges, useResultText } from './DecisionBadges';
import { useDecisions, useImportDecisions } from './queries';

const NO_FILTER = { search: '', assembly: '', year: '', kind: '', outcome: '', page: '1' };

/** A chosen value stays in sight while the list of options is still loading. */
const listed = (values: readonly string[] = [], current: string) =>
  withCurrent(toOptions(values, String), current, current);

export function DecisionsPage() {
  const { t } = useTranslation();
  const [filter, change] = useUrlFilter(NO_FILTER);
  const search = useDebounced(filter.search.trim());
  const { data, error } = useDecisions({ ...filter, search });
  const all = { id: '', name: t('decisions.all') };
  const filters = [filter.assembly, filter.year, filter.kind, filter.outcome];

  return (
    <Page>
      <PageHeader
        title={t('decisions.title')}
        intro={t('decisions.intro')}
        actions={
          data?.canManage && (
            <>
              <HeaderLink to="/decisions/new" icon={Plus} label={t('decisions.new')} opensEditor />
              <ImportDecisions />
            </>
          )
        }
      />
      <div>
        <FilterPanel
          id="decisions-search"
          search={filter.search}
          onSearch={(search) => change({ search })}
          active={filters}
        >
          <SelectField
            id="decisions-assembly"
            label={t('decisions.assembly')}
            value={filter.assembly}
            onChange={(assembly) => change({ assembly })}
            options={[all, ...listed(data?.assemblies, filter.assembly)]}
          />
          <SelectField
            id="decisions-year"
            label={t('decisions.year')}
            value={filter.year}
            onChange={(year) => change({ year })}
            options={[all, ...listed(data?.years, filter.year)]}
          />
          <SelectField
            id="decisions-kind"
            label={t('decisions.kind')}
            value={filter.kind}
            onChange={(kind) => change({ kind })}
            options={[
              all,
              ...toOptions(DecisionKindSchema.options, (kind) => t(`decisions.kinds.${kind}`)),
            ]}
          />
          <SelectField
            id="decisions-outcome"
            label={t('decisions.outcome')}
            value={filter.outcome}
            onChange={(outcome) => change({ outcome })}
            options={[
              all,
              ...toOptions(ProposalOutcomeSchema.options, (outcome) =>
                t(`proposals.outcomes.${outcome}`),
              ),
            ]}
          />
        </FilterPanel>
        {!data && <NotLoaded error={error} className="h-64" />}
        {data && (
          <Results
            data={data}
            showCount={Boolean(search || filters.some(Boolean))}
            onPageChange={(page) => change({ page: String(page) })}
          />
        )}
      </div>
    </Page>
  );
}

function Results({
  data,
  showCount,
  onPageChange,
}: {
  data: DecisionListDto;
  showCount: boolean;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      {data.total === 0 ? (
        <div role="status">
          <EmptyState>{t('decisions.empty')}</EmptyState>
        </div>
      ) : (
        <p
          role="status"
          className={showCount ? 'px-4 py-2 text-sm text-muted-foreground tabular-nums' : 'sr-only'}
        >
          {t('decisions.count', { count: data.total })}
        </p>
      )}
      <Rows
        items={data.decisions}
        names={[
          t('columns.decision'),
          t('columns.kind'),
          t('columns.event'),
          t('columns.date'),
          t('columns.outcome'),
        ]}
        columns="lg:grid-cols-[minmax(0,1fr)_9rem_11rem_8rem_11rem]"
      >
        {(decision) => <DecisionCells decision={decision} />}
      </Rows>
      <Pagination meta={data} onPageChange={onPageChange} />
    </div>
  );
}

function DecisionCells({ decision }: { decision: DecisionSummaryDto }) {
  const { t } = useTranslation();
  const resultText = useResultText()(decision);
  return (
    <>
      <div className="min-w-0 max-lg:basis-full">
        <RowTitle to={`/decisions/${decision.id}`}>{decision.title}</RowTitle>
        <Cell>{[decision.reference, resultText].filter(Boolean).join(' · ')}</Cell>
      </div>
      <Cell>{t(`decisions.kinds.${decision.kind}`)}</Cell>
      <Cell>{decision.assembly}</Cell>
      <Cell>{decision.decidedOn && formatDate(decision.decidedOn, 'UTC')}</Cell>
      <div className="flex flex-wrap gap-1.5">
        <OutcomeBadges decision={decision} />
      </div>
    </>
  );
}

function ImportDecisions() {
  const { t } = useTranslation();
  const upload = useImportDecisions();
  return (
    <BaseDialog.Root>
      <BaseDialog.Trigger
        render={<Button variant="outline" size="header" title={t('decisions.import.action')} />}
      >
        <Upload className="size-4" aria-hidden="true" />
        <span className="max-sm:sr-only">{t('decisions.import.action')}</span>
      </BaseDialog.Trigger>
      <DialogContent className="space-y-4">
        <DialogTitle>{t('decisions.import.title')}</DialogTitle>
        <DialogDescription>{t('decisions.import.explanation')}</DialogDescription>
        <div className="flex flex-wrap gap-2">
          <a
            className={buttonVariants({ variant: 'outline' })}
            href={apiUrl('/decisions/import/template')}
            download
          >
            {t('decisions.import.template')}
          </a>
          <FileButton
            inputLabel={t('decisions.import.choose')}
            accept=".xlsx,.csv"
            disabled={upload.isPending}
            onChoose={([file]) => upload.mutate(file)}
          >
            {t('decisions.import.choose')}
          </FileButton>
        </div>
        <ErrorAlert error={upload.error} className="wrap-anywhere" />
        {upload.data && (
          <Alert variant="success">
            {t('decisions.import.done', { count: upload.data.imported })}{' '}
            {upload.data.skipped > 0 &&
              t('decisions.import.skipped', { count: upload.data.skipped })}
          </Alert>
        )}
      </DialogContent>
    </BaseDialog.Root>
  );
}
