import { DraftType, QuestionSortSchema, type TopicDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { SelectField, TextField, toOptions } from '@/components/ui/fields';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Pagination } from '@/components/ui/pagination';
import { useDebounced } from '@/lib/useDebounced';
import { useDrafts, useQuestions } from '../queries';
import { QuestionRow } from './QuestionRow';

/** Fewer than this are all on the screen at once. */
const MIN_TO_SEARCH = 3;

export const ALL_QUESTIONS = { search: '', sort: 'activity', page: '1' };
type Filter = typeof ALL_QUESTIONS;

/** The written questions of a topic with their answers. */
export function QuestionList({
  topic,
  filter,
  onFilter,
}: {
  topic: TopicDto;
  /** The page keeps it: in the address bar when the page is about this topic. */
  filter: Filter;
  onFilter: (patch: Partial<Filter>) => void;
}) {
  const { t } = useTranslation();
  const drafts = useDrafts(topic.id);
  const questions = useQuestions(topic.id, {
    // An address can be typed by hand
    sort: QuestionSortSchema.catch('activity').parse(filter.sort),
    page: Number(filter.page) || 1,
    search: useDebounced(filter.search.trim()),
  });

  return (
    <section aria-labelledby="topic-questions" className="space-y-4">
      <h2 id="topic-questions" className="text-lg font-semibold">
        {t('topics.questions.title')}
      </h2>
      {(topic.numOfQuestions > MIN_TO_SEARCH || filter.search) && (
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,15rem)]">
          <TextField
            id="questions-search"
            label={t('topics.questions.search')}
            type="search"
            value={filter.search}
            onChange={(value) => onFilter({ search: value })}
          />
          <SelectField
            id="questions-sort"
            label={t('topics.filters.sort')}
            value={filter.sort}
            onChange={(value) => onFilter({ sort: value })}
            options={toOptions(QuestionSortSchema.options, (sort) =>
              t(`topics.questions.sort.${sort}`),
            )}
          />
        </div>
      )}
      {!questions.data && <NotLoaded error={questions.error} className="h-40" />}
      {questions.data?.questions.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t(filter.search ? 'common.noResults' : 'topics.questions.empty')}
        </p>
      )}
      <ul className="empty:hidden">
        {questions.data?.questions.map((question) => (
          <li key={question.id}>
            <QuestionRow
              topic={topic}
              question={question}
              answerDraft={drafts.data?.drafts.find(
                (draft) => draft.type === DraftType.ANSWER && draft.refId === question.id,
              )}
            />
          </li>
        ))}
      </ul>
      {questions.data && (
        <Pagination
          meta={questions.data}
          onPageChange={(page) => onFilter({ page: String(page) })}
        />
      )}
    </section>
  );
}
