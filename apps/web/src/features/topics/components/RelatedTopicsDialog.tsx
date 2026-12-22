import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDebounced } from '@/lib/useDebounced';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useRelatedTopics, useSetRelated, useTopics } from '../api';

export function RelatedTopicsDialog({
  topicId,
  onClose,
}: {
  topicId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [search, setSearch] = useState('');
  const related = useRelatedTopics(topicId);
  const setRelated = useSetRelated(topicId);
  const results = useTopics({
    search: useDebounced(search),
    categoryId: '',
    eventId: '',
    archived: false,
    sort: 'newest',
    page: 1,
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
        <ul className="mt-4 divide-y divide-border">
          {related.data?.related.map((topic) => (
            <li key={topic.id} className="flex items-center justify-between gap-3 py-1 text-sm">
              <span>{topic.name}</span>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('topics.related.remove', { name: topic.name })}
                onClick={() => setRelated.mutate({ otherId: topic.id, linked: false })}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
          {related.data?.related.length === 0 && (
            <li className="py-2 text-sm text-muted-foreground">{t('topics.related.none')}</li>
          )}
        </ul>
        <div className="mt-4 space-y-3">
          <Field id="related-search" label={t('topics.related.search')}>
            <Input
              id="related-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </Field>
          <ul className="divide-y divide-border">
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
        {setRelated.error && <Alert variant="error">{errorMessage(setRelated.error)}</Alert>}
      </DialogContent>
    </Dialog>
  );
}
