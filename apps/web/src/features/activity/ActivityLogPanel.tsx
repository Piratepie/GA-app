import { ACTIVITY_AREAS } from '@ga-app/shared';
import { Download, SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterPanel } from '@/components/ui/filter-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { apiUrl } from '@/lib/basePath';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { ActivityEntry } from './ActivityEntry';
import { useActivity } from './api';
import { LogCheck } from './LogCheck';

const WHO = ['ELEVATED', 'ADMIN', 'ROLE', 'MEMBER', 'SYSTEM'] as const;
const NO_FILTER = { search: '', area: '', who: '', from: '', to: '' };

/** Start of a day in the time zone of the browser, `offset` days later. */
function startOfDay(day: string, offset = 0): string | null {
  const date = new Date(`${day}T00:00`);
  if (Number.isNaN(date.getTime())) return null;
  date.setDate(date.getDate() + offset);
  return date.toISOString();
}

function toQuery({ search, area, who, from, to }: typeof NO_FILTER): URLSearchParams {
  const query = {
    search: search.trim(),
    area,
    who,
    from: startOfDay(from),
    until: startOfDay(to, 1),
  };
  return new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) => (value ? [[key, value]] : [])),
  );
}

/** Who did what in the app. Shown as a part of the settings, so its address keeps the tab. */
export function ActivityLogPanel() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [filter, setFilter] = useUrlFilter({ tab: '', page: '1', ...NO_FILTER });
  const query = useDebounced(toQuery(filter).toString());
  const activity = useActivity(`${query}&page=${Number(filter.page) || 1}`);
  const change = (patch: Partial<typeof NO_FILTER>) => setFilter({ ...patch, page: '1' });

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-muted-foreground">{t('activity.description')}</p>
      <LogCheck />

      <FilterPanel
        className="lg:grid-cols-3"
        activeCount={[filter.area, filter.who, filter.from, filter.to].filter(Boolean).length}
        search={
          <div className="space-y-1.5">
            <Label htmlFor="activity-search">{t('activity.search')}</Label>
            <Input
              id="activity-search"
              type="search"
              value={filter.search}
              onChange={(event) => change({ search: event.target.value })}
            />
          </div>
        }
      >
        <div className="space-y-1.5">
          <Label htmlFor="activity-who">{t('activity.who')}</Label>
          <Select
            id="activity-who"
            value={filter.who}
            onChange={(event) => change({ who: event.target.value })}
          >
            <option value="">{t('activity.everybody')}</option>
            {WHO.map((who) => (
              <option key={who} value={who}>
                {t(`activity.whoOptions.${who}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="activity-area">{t('activity.area')}</Label>
          <Select
            id="activity-area"
            value={filter.area}
            onChange={(event) => change({ area: event.target.value })}
          >
            <option value="">{t('activity.everything')}</option>
            {ACTIVITY_AREAS.map((area) => (
              <option key={area} value={area}>
                {t(`activity.areas.${area}`)}
              </option>
            ))}
          </Select>
        </div>
        {(['from', 'to'] as const).map((side) => (
          <div key={side} className="space-y-1.5">
            <Label htmlFor={`activity-${side}`}>{t(`activity.${side}`)}</Label>
            <Input
              id={`activity-${side}`}
              type="date"
              value={filter[side]}
              onChange={(event) => change({ [side]: event.target.value })}
            />
          </div>
        ))}
        <a
          href={apiUrl(`/activity/export?${query}`)}
          className={buttonVariants({ variant: 'outline', className: 'self-end' })}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('activity.export')}
        </a>
      </FilterPanel>

      {activity.isLoading && <Skeleton className="h-64 w-full" />}
      {activity.error && <Alert variant="error">{errorMessage(activity.error)}</Alert>}
      {activity.data?.entries.length === 0 && (
        <EmptyState icon={SearchX}>{t('common.noResults')}</EmptyState>
      )}
      {activity.data && (
        <>
          <ol className="divide-y divide-border rounded-lg border border-border bg-background">
            {activity.data.entries.map((entry) => (
              <li key={entry.seq} className="p-4">
                <ActivityEntry entry={entry} />
              </li>
            ))}
          </ol>
          <Pagination
            meta={activity.data.meta}
            onPageChange={(page) => setFilter({ page: String(page) })}
          />
        </>
      )}
    </div>
  );
}
