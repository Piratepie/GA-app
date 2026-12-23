import type { UsefulLinkDto } from '@ga-app/shared';
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EventField } from '@/components/publish/fields';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDeleteLink, useSaveLink, useSwapLinks, useUsefulLinks } from './api';
import { AddButton, EditModeSwitch } from './SectionHeader';

export function UsefulLinksPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [editMode, setEditMode] = useState(false);
  const editing = editMode && can('dashboard.manage');
  const errorMessage = useErrorMessage();
  const { data, error, isLoading } = useUsefulLinks();
  const remove = useDeleteLink();
  const [form, setForm] = useState<UsefulLinkDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<UsefulLinkDto | null>(null);
  const links = data?.links ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('dashboard.links.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('dashboard.links.intro')}</p>
        </div>
        {can('dashboard.manage') && (
          <div className="flex min-h-11 items-center gap-4">
            <EditModeSwitch checked={editMode} onChange={setEditMode} />
            {editing && (
              <AddButton label={t('dashboard.links.new')} onClick={() => setForm('new')} />
            )}
          </div>
        )}
      </div>
      {isLoading && <Skeleton className="h-24 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data && links.length === 0 && (
        <p className="py-2 text-sm text-muted-foreground">{t('dashboard.links.empty')}</p>
      )}
      {links.length > 0 && (
        <Card>
          <ul className="divide-y divide-border">
            {links.map((link, index) => (
              <li key={link.id} className="px-4 py-1">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center gap-2 text-sm font-medium text-esn-cyan-text underline-offset-4 hover:underline"
                >
                  <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{link.name}</span>
                  {link.eventName && (
                    <span className="text-xs font-normal text-muted-foreground">
                      {link.eventName}
                    </span>
                  )}
                </a>
                {editing && (
                  <LinkActions
                    link={link}
                    previous={links[index - 1]}
                    next={links[index + 1]}
                    onEdit={() => setForm(link)}
                    onDelete={() => setDeleting(link)}
                  />
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {form && (
        <LinkDialog {...(form === 'new' ? {} : { link: form })} onClose={() => setForm(null)} />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('dashboard.deleteTitle', { name: deleting?.name ?? '' })}
        description={t('dashboard.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setDeleting(null)}
        onConfirm={() => (deleting ? remove.mutateAsync(deleting.id) : Promise.resolve())}
      />
    </div>
  );
}

function LinkActions({
  link,
  previous,
  next,
  onEdit,
  onDelete,
}: {
  link: UsefulLinkDto;
  previous: UsefulLinkDto | undefined;
  next: UsefulLinkDto | undefined;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const swap = useSwapLinks();
  const swapWith = (other: UsefulLinkDto | undefined) => {
    if (!other) return;
    swap.mutate(
      { id: link.id, otherLinkId: other.id },
      { onError: (err) => notify(errorMessage(err), 'error') },
    );
  };
  const { name } = link;
  return (
    <div className="flex gap-2 pb-2">
      <Button
        size="icon"
        variant="outline"
        aria-label={t('dashboard.links.up', { name })}
        disabled={!previous || swap.isPending}
        onClick={() => swapWith(previous)}
      >
        <ArrowUp className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button
        size="icon"
        variant="outline"
        aria-label={t('dashboard.links.down', { name })}
        disabled={!next || swap.isPending}
        onClick={() => swapWith(next)}
      >
        <ArrowDown className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button
        size="icon"
        variant="outline"
        aria-label={t('dashboard.editItem', { name })}
        onClick={onEdit}
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button
        size="icon"
        variant="outline"
        aria-label={t('dashboard.deleteItem', { name })}
        onClick={onDelete}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

function LinkDialog({ link, onClose }: { link?: UsefulLinkDto; onClose: () => void }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const save = useSaveLink(link?.id);
  const [name, setName] = useState(link?.name ?? '');
  const [url, setUrl] = useState(link?.url ?? 'https://');
  const [eventId, setEventId] = useState(link?.eventId ?? null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ name, url, eventId }, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t(link ? 'dashboard.links.edit' : 'dashboard.links.new')}</DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <Field id="link-name" label={t('dashboard.name')}>
            <Input
              id="link-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={200}
            />
          </Field>
          <Field id="link-url" label={t('dashboard.links.url')}>
            <Input
              id="link-url"
              type="url"
              pattern="https?://.+"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              required
            />
          </Field>
          <EventField id="link-event" value={eventId} current={link} onChange={setEventId} />
          {save.error && <Alert variant="error">{errorMessage(save.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t(link ? 'common.save' : 'common.create')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
