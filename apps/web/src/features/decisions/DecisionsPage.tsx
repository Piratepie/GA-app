import {
  DecisionKindSchema,
  type DecisionListDto,
  type DecisionSummaryDto,
  ProposalOutcomeSchema,
} from '@ga-app/shared';
import { Plus, SearchX } from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { EntryList, EntryRow } from '@/components/ui/entry-list';
import { Field } from '@/components/ui/field';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { apiUrl } from '@/lib/basePath';
import { formatDate } from '@/lib/dates';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { useDecisions, useImportDecisions } from './api';
import { OutcomeBadges, useResultText } from './DecisionBadges';

const NO_FILTER = { search: '', assembly: '', year: '', kind: '', outcome: '', page: '1' };

export function DecisionsPage() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [filter, setFilter] = useUrlFilter(NO_FILTER);
  const search = useDebounced(filter.search.trim());
  const { data, error, isLoading } = useDecisions({ ...filter, search });
  const change = (patch: Partial<typeof NO_FILTER>) => setFilter({ ...patch, page: '1' });
  const folded = [filter.assembly, filter.year, filter.kind, filter.outcome];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('decisions.title')}
        intro={t('decisions.intro')}
        actions={
          data?.canManage && (
            <Link to="/decisions/new" className={buttonVariants()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('decisions.new')}
            </Link>
          )
        }
      />
      {data?.canManage && <ImportCard />}
      <FilterPanel
        alwaysFolds
        className="lg:grid-cols-3"
        activeCount={folded.filter(Boolean).length}
        search={
          <Field id="decisions-search" label={t('common.search')}>
            <Input
              id="decisions-search"
              type="search"
              value={filter.search}
              onChange={(event) => change({ search: event.target.value })}
            />
          </Field>
        }
      >
        <FilterSelect
          id="decisions-assembly"
          label={t('decisions.assembly')}
          value={filter.assembly}
          onChange={(assembly) => change({ assembly })}
          options={withCurrent(data?.assemblies, filter.assembly)}
        />
        <FilterSelect
          id="decisions-year"
          label={t('decisions.year')}
          value={filter.year}
          onChange={(year) => change({ year })}
          options={withCurrent(data?.years, filter.year)}
        />
        <FilterSelect
          id="decisions-kind"
          label={t('decisions.kind')}
          value={filter.kind}
          onChange={(kind) => change({ kind })}
          options={DecisionKindSchema.options.map((kind) => [kind, t(`decisions.kinds.${kind}`)])}
        />
        <FilterSelect
          id="decisions-outcome"
          label={t('decisions.outcome')}
          value={filter.outcome}
          onChange={(outcome) => change({ outcome })}
          options={ProposalOutcomeSchema.options.map((outcome) => [
            outcome,
            t(`proposals.outcomes.${outcome}`),
          ])}
        />
      </FilterPanel>
      {isLoading && <Skeleton className="h-64 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data && <Results data={data} onPageChange={(page) => setFilter({ page: String(page) })} />}
    </div>
  );
}

type Option = readonly [value: string, label: string];

/** A chosen value stays in sight while the list of options is still loading. */
const withCurrent = (values: readonly string[] = [], current: string): Option[] =>
  [...new Set(current ? [...values, current] : values)].map((value) => [value, value]);

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Field id={id} label={label}>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t('decisions.all')}</option>
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function Results({
  data,
  onPageChange,
}: {
  data: DecisionListDto;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div className="text-sm text-muted-foreground" aria-live="polite">
        {data.total === 0 ? (
          <EmptyState icon={SearchX}>{t('decisions.empty')}</EmptyState>
        ) : (
          t('decisions.count', { count: data.total })
        )}
      </div>
      <EntryList>
        {data.decisions.map((decision) => (
          <li key={decision.id}>
            <DecisionRow decision={decision} />
          </li>
        ))}
      </EntryList>
      <Pagination meta={data} onPageChange={onPageChange} />
    </>
  );
}

function DecisionRow({ decision }: { decision: DecisionSummaryDto }) {
  const { t } = useTranslation();
  const resultText = useResultText()(decision);
  return (
    <EntryRow
      title={decision.title}
      to={`/decisions/${decision.id}`}
      badges={<OutcomeBadges decision={decision} />}
      facts={[
        decision.reference,
        t(`decisions.kinds.${decision.kind}`),
        resultText,
        ...whenAndWhere(decision),
      ]}
    />
  );
}

/** The assembly and the day, as far as they are known. */
function whenAndWhere({ assembly, decidedOn }: DecisionSummaryDto) {
  // A calendar day has no time zone, so it must not shift by one.
  return [assembly, decidedOn && formatDate(decidedOn, 'UTC')].filter(Boolean);
}

export function WhenAndWhere({ decision }: { decision: DecisionSummaryDto }): ReactNode {
  const parts = whenAndWhere(decision);
  if (parts.length === 0) return null;
  return <p className="text-sm break-words text-muted-foreground">{parts.join(' · ')}</p>;
}

function ImportCard() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const fileInput = useRef<HTMLInputElement>(null);
  const upload = useImportDecisions();
  return (
    <Card className="p-5">
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-medium">
          {t('decisions.import.title')}
        </summary>
        <div className="mt-3 space-y-4 text-sm">
          <p>{t('decisions.import.explanation')}</p>
          <div className="flex flex-wrap gap-2">
            <a
              className={buttonVariants({ variant: 'outline' })}
              href={apiUrl('/decisions/import/template')}
              download
            >
              {t('decisions.import.template')}
            </a>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              aria-label={t('decisions.import.choose')}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) upload.mutate(file);
              }}
            />
            <Button disabled={upload.isPending} onClick={() => fileInput.current?.click()}>
              {t('decisions.import.choose')}
            </Button>
          </div>
          {upload.error && (
            <Alert variant="error">
              <span className="break-words">{errorMessage(upload.error)}</span>
            </Alert>
          )}
          {upload.data && (
            <Alert variant="success">
              {t('decisions.import.done', { count: upload.data.imported })}{' '}
              {upload.data.skipped > 0 &&
                t('decisions.import.skipped', { count: upload.data.skipped })}
            </Alert>
          )}
        </div>
      </details>
    </Card>
  );
}
