import type { AgendaItemDto } from '@ga-app/shared';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/layout/Section';
import { Button } from '@/components/ui/button';
import { EditButton } from '@/components/ui/edit-button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { FormDialog } from '@/components/ui/form-dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { RichText } from '@/components/ui/rich-text';
import { Skeleton } from '@/components/ui/skeleton';
import { loadWithRetry } from '@/lib/lazyPage';
import { ItemLinks, useItemLinks } from './ItemLinks';
import { useItemContext, useItemContextToEdit, useSaveItemContext } from './queries';

/** Loaded on demand, because the editor is large and few people write. */
const RichTextEditor = lazy(async () => {
  const editor = await loadWithRetry(() => import('@/components/ui/rich-text-editor'));
  return { default: editor.RichTextEditor };
});

/** Everything there is to read about an item. Shown when somebody opens it. */
export function ItemDetails({
  item,
  onEditContext,
}: {
  item: AgendaItemDto;
  onEditContext: () => void;
}) {
  const { t } = useTranslation();
  const links = useItemLinks()(item);
  const isWriting = item.canEditContext && !item.hasContext;
  return (
    <>
      {(item.description || item.hasContext || isWriting) && (
        <Section
          title={t('agenda.times.about')}
          actions={
            item.canEditContext &&
            item.hasContext && (
              <EditButton
                label={t('agenda.editContext')}
                name={item.title}
                onClick={onEditContext}
              />
            )
          }
        >
          {item.description && (
            <p className="break-words whitespace-pre-wrap">{item.description}</p>
          )}
          {item.hasContext && <ContextText itemId={item.id} />}
          {isWriting && (
            <Button
              variant="link"
              className="px-0"
              aria-label={`${t('agenda.writeContext')}: ${item.title}`}
              onClick={onEditContext}
            >
              {t('agenda.writeContext')}
            </Button>
          )}
        </Section>
      )}
      {links.length > 0 && (
        <Section title={t('agenda.times.linked')}>
          <ItemLinks links={links} />
        </Section>
      )}
    </>
  );
}

/** The explanation of an item. */
export function ContextText({ itemId }: { itemId: string }) {
  const { data, error } = useItemContext(itemId);
  if (data) return <RichText html={data.content} />;
  return <NotLoaded error={error} className="h-16" />;
}

/** For the chair, and for whoever submitted the proposal that the item is about. */
export function ContextDialog({ item, onClose }: { item: AgendaItemDto; onClose: () => void }) {
  const { t } = useTranslation();
  const { data, error } = useItemContextToEdit(item.id);
  const save = useSaveItemContext(item.id);
  const [draft, setDraft] = useState<string | null>(null);

  const submit = () => {
    if (!data) return;
    const previous = data.content;
    return save.mutateAsync({ content: draft ?? previous, previous });
  };

  return (
    <FormDialog
      title={t('agenda.contextFor', { title: item.title })}
      description={t('agenda.editContextHint')}
      className="max-w-2xl"
      submitLabel={t('common.save')}
      disabled={!data}
      onSubmit={submit}
      onClose={onClose}
    >
      <ErrorAlert error={error} />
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
    </FormDialog>
  );
}
