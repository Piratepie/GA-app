import type { TopicSummaryDto } from '@ga-app/shared';
import { ArrowRight } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Cell, type Column, Rows, RowTitle } from '@/components/ui/rows';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/cn';
import { formatDateTime, formatWeekday } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { isLiveNow, nextSort, type TopicSort, topicMoment } from '../domain/topic';
import { CategoryLabel } from './CategoryLabel';
import { TopicSelection } from './TopicSelection';
import { TopicStatusBadge } from './TopicStatusBadge';

const COLUMNS =
  'lg:grid-cols-[minmax(0,1fr)_7rem_7rem_6rem_7rem_6rem] xl:grid-cols-[minmax(0,1fr)_7.5rem_9rem_6rem_9rem_9.5rem]';

/**
 * Topics in columns: what, the category, about whom, how many questions, when, and whether it is open. Whoever
 * manages topics can select some, and open, close, archive or delete them together.
 */
export function TopicRows({
  topics,
  currentEventId,
  sort,
  onSort,
}: {
  topics: readonly TopicSummaryDto[];
  /** Topics of any other event say which one. */
  currentEventId?: string | undefined;
  /** Leave out where the names of the columns do not sort. */
  sort?: TopicSort | null;
  onSort?: (sort: TopicSort | null) => void;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  // Without the ones that a filter or somebody else took away in the meantime
  const selected = topics.filter(({ id }) => selectedIds.includes(id));
  const canManage = can('topics.manage') && topics.length > 0;
  const sortable = (by: TopicSort['by']): Pick<Column, 'sort'> =>
    onSort
      ? {
          sort: {
            direction: sort?.by === by ? sort.direction : null,
            onClick: () => onSort(nextSort(sort, by)),
          },
        }
      : {};
  const names: [Column, ...Column[]] = [
    { name: t('topics.columns.topic'), ...sortable('name') },
    { name: t('topics.columns.category'), ...sortable('category') },
    { name: t('topics.columns.about') },
    { name: t('topics.columns.activity'), isNumber: true, ...sortable('questions') },
    { name: t('topics.columns.when'), ...sortable('date') },
    { name: t('topics.columns.status') },
  ];
  return (
    <Rows
      items={topics}
      head={
        canManage && (
          <TopicSelection
            topics={topics}
            selected={selected}
            onSelect={setSelectedIds}
            names={names}
            columns={COLUMNS}
          />
        )
      }
      names={names}
      columns={COLUMNS}
    >
      {(topic) => (
        <TopicCells
          topic={topic}
          showEvent={topic.eventId !== currentEventId}
          checkbox={
            canManage && (
              <input
                type="checkbox"
                aria-label={t('topics.selection.select', { name: topic.name })}
                className="relative z-10 me-3 mt-0.5 after:absolute after:-inset-3"
                checked={selected.includes(topic)}
                onChange={(event) =>
                  setSelectedIds(
                    event.target.checked
                      ? [...selectedIds, topic.id]
                      : selectedIds.filter((id) => id !== topic.id),
                  )
                }
              />
            )
          }
        />
      )}
    </Rows>
  );
}

function TopicCells({
  topic,
  showEvent,
  checkbox,
}: {
  topic: TopicSummaryDto;
  showEvent: boolean;
  checkbox: ReactNode;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const moment = topicMoment(topic);
  return (
    <>
      <div className="flex items-start min-w-0 max-lg:order-1 max-lg:w-0 max-lg:grow">
        {checkbox}
        <div className="min-w-0 space-y-0.5">
          <RowTitle to={`/topics/${topic.id}`}>{topic.name}</RowTitle>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            <span>{t(`topics.types.${topic.type}`)}</span>
            {showEvent && <span className="wrap-anywhere">{topic.event.name}</span>}
          </div>
        </div>
      </div>
      {/* On a phone these share one line below the title. */}
      <div
        className={cn(
          'flex flex-wrap gap-x-3 max-lg:order-2 max-lg:basis-full lg:contents',
          checkbox && 'max-lg:ps-8',
        )}
      >
        <Cell>
          <CategoryLabel category={topic.category} />
        </Cell>
        <Cell>{topic.subjects.map((subject) => subject.name).join(', ') || <Nothing />}</Cell>
        <Cell isNumber>
          <span aria-hidden="true" className="max-lg:hidden">
            {topic.numOfQuestions}
          </span>
          {/* A phone does not show the name of the column. */}
          <span className="lg:sr-only">
            {t('topics.questionCount', { count: topic.numOfQuestions })}
          </span>
        </Cell>
        <Cell>
          {moment ? (
            t(`topics.when.${moment.kind}`, {
              // The hour only matters for what still has to happen.
              time: (moment.isPast ? formatWeekday : formatDateTime)(moment.at, config.timezone),
            })
          ) : (
            <Nothing />
          )}
        </Cell>
      </div>
      <div className="flex items-center justify-between gap-3 max-lg:order-1 max-lg:self-start">
        <TopicStatusBadge topic={topic} />
        {isLiveNow(topic) && (
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-accent-foreground">
            {t('topics.join')}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </span>
        )}
      </div>
    </>
  );
}

/** Keeps the column readable; on a phone there are no columns. */
function Nothing() {
  return (
    <span aria-hidden="true" className="max-lg:hidden">
      –
    </span>
  );
}
