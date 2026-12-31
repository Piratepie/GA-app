import type { PostDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { choiceClass } from '@/components/ui/choice';
import { TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { cn } from '@/lib/cn';
import { useDebounced } from '@/lib/useDebounced';
import { possibleOriginals } from '../domain/posts';
import { useMarkDuplicate, usePosts, useSimilarQuestions } from '../queries';

const SHOWN = 6;

interface Original {
  id: string;
  summary: string;
  detail: string | undefined;
}

/** Chooses which question asks the same: one of this topic, or a similar one of another. */
export function MarkDuplicateDialog({
  topicId,
  post,
  onClose,
}: {
  topicId: string;
  post: PostDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [chosenId, setChosenId] = useState<string | null>(null);
  const mark = useMarkDuplicate(topicId, post.id);
  const { data } = usePosts(topicId);
  const text = useDebounced(search.trim(), 300) || (post.summary ?? '');
  const similar = useSimilarQuestions(topicId, text, text !== '');

  const wanted = search.trim().toLowerCase();
  const ofTopic = possibleOriginals(post, data?.posts ?? [])
    .filter((other) => `${other.summary} ${other.text}`.toLowerCase().includes(wanted))
    .slice(0, SHOWN);
  const ofOthers = (similar.data?.questions ?? []).filter(({ topic }) => topic.id !== topicId);
  const originals: Original[] = [
    ...ofTopic.map((other) => ({
      id: other.id,
      summary: other.summary ?? other.text,
      detail: other.author?.name,
    })),
    ...ofOthers.map((question) => ({
      id: question.id,
      summary: question.summary,
      detail: question.topic.name,
    })),
  ];
  // A choice that is no longer on the screen must not be sent.
  const chosen = originals.find(({ id }) => id === chosenId);

  return (
    <FormDialog
      title={t('topics.duplicates.title')}
      description={post.summary ?? undefined}
      submitLabel={t('topics.duplicates.confirm')}
      disabled={!chosen}
      onSubmit={() => chosen && mark.mutateAsync(chosen.id)}
      onClose={onClose}
    >
      <TextField
        id="duplicate-search"
        label={t('topics.duplicates.search')}
        type="search"
        value={search}
        onChange={setSearch}
      />
      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-2 text-sm font-semibold">{t('topics.duplicates.choose')}</legend>
        {originals.map(({ id, summary, detail }) => (
          <label key={id} className={cn(choiceClass, 'cursor-pointer')}>
            <input
              type="radio"
              name="original"
              className="size-5 shrink-0 accent-primary"
              checked={id === chosenId}
              onChange={() => setChosenId(id)}
            />
            <span className="min-w-0 flex-1 wrap-anywhere">
              {summary}
              <span className="block text-sm font-normal text-muted-foreground">{detail}</span>
            </span>
          </label>
        ))}
        {originals.length === 0 && (
          <p role="status" className="text-muted-foreground">
            {t('topics.duplicates.none')}
          </p>
        )}
      </fieldset>
    </FormDialog>
  );
}
