import { ACTIVITY_AREAS } from '@ga-app/shared';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { SelectField, TextField, toOptions } from '@/components/ui/fields';
import { FilterPanel } from '@/components/ui/filter-panel';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Pagination } from '@/components/ui/pagination';
import { apiUrl } from '@/lib/basePath';
import { useDebounced } from '@/lib/useDebounced';
import { useUrlFilter } from '@/lib/useUrlFilter';
import { ActivityEntry } from './ActivityEntry';
import { LogCheck } from './LogCheck';
import { useActivity } from './queries';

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
  const [filter, change] = useUrlFilter({ tab: '', page: '1', ...NO_FILTER });
  const query = useDebounced(toQuery(filter).toString());
  const activity = useActivity(`${query}&page=${Number(filter.page) || 1}`);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <FilterPanel
          id="activity-search"
          label={t('activity.search')}
          search={filter.search}
          onSearch={(search) => change({ search })}
          active={[filter.area, filter.who, filter.from, filter.to]}
        >
          <SelectField
            id="activity-who"
            label={t('activity.who')}
            value={filter.who}
            options={[
              { id: '', name: t('activity.everybody') },
              ...toOptions(WHO, (who) => t(`activity.whoOptions.${who}`)),
            ]}
            onChange={(who) => change({ who })}
          />
          <SelectField
            id="activity-area"
            label={t('activity.area')}
            value={filter.area}
            options={[
              { id: '', name: t('activity.everything') },
              ...toOptions(ACTIVITY_AREAS, (area) => t(`activity.areas.${area}`)),
            ]}
            onChange={(area) => change({ area })}
          />
          {(['from', 'to'] as const).map((side) => (
            <TextField
              key={side}
              id={`activity-${side}`}
              label={t(`activity.${side}`)}
              type="date"
              value={filter[side]}
              onChange={(value) => change({ [side]: value })}
            />
          ))}
        </FilterPanel>
      </div>
      <div className="flex flex-wrap gap-2">
        <LogCheck />
        <a
          href={apiUrl(`/activity/export?${query}`)}
          className={buttonVariants({ variant: 'outline' })}
        >
          <Download className="size-4" aria-hidden="true" />
          {t('activity.export')}
        </a>
      </div>

      {!activity.data && <NotLoaded error={activity.error} className="h-64" />}
      {activity.data?.entries.length === 0 && <EmptyState>{t('common.noResults')}</EmptyState>}
      {activity.data && (
        <>
          <ol className="empty:hidden">
            {activity.data.entries.map((entry) => (
              <li key={entry.seq} className="py-3">
                <ActivityEntry entry={entry} />
              </li>
            ))}
          </ol>
          <Pagination
            meta={activity.data.meta}
            onPageChange={(page) => change({ page: String(page) })}
          />
        </>
      )}
    </div>
  );
}
