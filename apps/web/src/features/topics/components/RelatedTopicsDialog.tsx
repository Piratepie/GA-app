import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { TextField } from '@/components/ui/fields';
import { useDebounced } from '@/lib/useDebounced';
import { useRelatedTopics, useSetRelated, useTopics } from '../queries';

export function RelatedTopicsDialog({
  topicId,
  onClose,
}: {
  topicId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const related = useRelatedTopics(topicId);
  const setRelated = useSetRelated(topicId);
  const results = useTopics({
    search: useDebounced(search),
    pageSize: 10,
  });
  const linkedIds = new Set(related.data?.related.map((topic) => topic.id));
  const candidates = results.data?.topics.filter(
    (topic) => topic.id !== topicId && !linkedIds.has(topic.id),
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('topics.related.title')}</DialogTitle>
        <ul className="mt-4">
          {related.data?.related.map((topic) => (
            <li key={topic.id} className="flex items-center justify-between gap-3 py-1 text-sm">
              <span>{topic.name}</span>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('topics.related.remove', { name: topic.name })}
                onClick={() => setRelated.mutate({ otherId: topic.id, linked: false })}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
          {related.data?.related.length === 0 && (
            <li className="py-2 text-sm text-muted-foreground">{t('topics.related.none')}</li>
          )}
        </ul>
        <div className="mt-4 space-y-3">
          <TextField
            id="related-search"
            label={t('topics.related.search')}
            type="search"
            value={search}
            onChange={setSearch}
          />
          <ul>
            {candidates?.map((topic) => (
              <li key={topic.id} className="flex items-center justify-between gap-3 py-1 text-sm">
                <span>{topic.name}</span>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={t('topics.related.add', { name: topic.name })}
                  onClick={() => setRelated.mutate({ otherId: topic.id, linked: true })}
                >
                  {t('common.add')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
        <ErrorAlert error={setRelated.error} />
      </DialogContent>
    </Dialog>
  );
}
