import type { AgendaItemDto } from '@ga-app/shared';
import { FileText } from 'lucide-react';
import { type FormEvent, lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { RichText } from '@/components/ui/rich-text';
import { Skeleton } from '@/components/ui/skeleton';
import { loadWithRetry } from '@/lib/lazyPage';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useItemContext, useItemContextToEdit, useSaveItemContext } from './api';
import { ItemLinks } from './ItemLinks';

/** Loaded on demand, because the editor is large and few people write. */
const RichTextEditor = lazy(async () => {
  const editor = await loadWithRetry(() => import('@/components/ui/rich-text-editor'));
  return { default: editor.RichTextEditor };
});

/** Everything there is to read about an item. Shown when somebody opens it. */
export function ItemDetails({ item }: { item: AgendaItemDto }) {
  return (
    <div className="space-y-3">
      {item.description && <p className="break-words whitespace-pre-wrap">{item.description}</p>}
      {item.hasContext && <ContextText itemId={item.id} />}
      <ItemLinks item={item} />
    </div>
  );
}

/** For the chair, and for whoever submitted the proposal that the item is about. */
export function EditContextButton({ item }: { item: AgendaItemDto }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const label = t(item.hasContext ? 'agenda.editContext' : 'agenda.writeContext');
  return (
    <>
      <Button
        variant="outline"
        aria-label={`${label}: ${item.title}`}
        onClick={() => setEditing(true)}
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        {label}
      </Button>
      {editing && <ContextDialog item={item} onClose={() => setEditing(false)} />}
    </>
  );
}

function ContextText({ itemId }: { itemId: string }) {
  const errorMessage = useErrorMessage();
  const { data, error } = useItemContext(itemId);
  if (data) return <RichText html={data.content} />;
  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  return <Skeleton className="h-16 w-full" />;
}

function ContextDialog({ item, onClose }: { item: AgendaItemDto; onClose: () => void }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const { data, error } = useItemContextToEdit(item.id);
  const save = useSaveItemContext(item.id);
  const [draft, setDraft] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!data) return;
    const previous = data.content;
    save.mutate({ content: draft ?? previous, previous }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>{t('agenda.contextFor', { title: item.title })}</DialogTitle>
        <DialogDescription>{t('agenda.editContextHint')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          {error && <Alert variant="error">{errorMessage(error)}</Alert>}
          {data && (
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <RichTextEditor
                label={t('agenda.explanation')}
                value={data.content}
                onChange={setDraft}
                allowImages={false}
              />
            </Suspense>
          )}
          {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending || !data}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
