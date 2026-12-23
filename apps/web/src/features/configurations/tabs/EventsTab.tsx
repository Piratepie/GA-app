import type { GaEventDto } from '@ga-app/shared';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/dates';
import {
  useArchiveEvent,
  useCreateEvent,
  useDeleteEvent,
  useEvents,
  useUnarchiveEvent,
  useUpdateEvent,
} from '../api';

export function EventsTab() {
  const { t } = useTranslation();
  const { notify } = useToast();

  const [showArchived, setShowArchived] = useState(false);
  const eventsQuery = useEvents(showArchived);
  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent();
  const archiveEvent = useArchiveEvent();
  const unarchiveEvent = useUnarchiveEvent();
  const deleteEvent = useDeleteEvent();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GaEventDto | null>(null);
  const [name, setName] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState<GaEventDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setStartsOn('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (ev: GaEventDto) => {
    setEditing(ev);
    setName(ev.name);
    setStartsOn(ev.startsOn ?? '');
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Event name is required.');
      return;
    }

    const input = { name: name.trim(), startsOn: startsOn || null };
    try {
      if (editing) {
        await updateEvent.mutateAsync({ id: editing.id, input });
        notify(t('configurations.events.updated'), 'success');
      } else {
        await createEvent.mutateAsync(input);
        notify(t('configurations.events.created'), 'success');
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save event');
    }
  };

  const handleArchiveToggle = async (ev: GaEventDto) => {
    try {
      if (ev.archivedAt) {
        await unarchiveEvent.mutateAsync(ev.id);
        notify(t('configurations.events.unarchivedMsg'), 'success');
      } else {
        await archiveEvent.mutateAsync(ev.id);
        notify(t('configurations.events.archivedMsg'), 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleting) return;
    setDeleteError(null);
    try {
      await deleteEvent.mutateAsync(deleting.id);
      setDeleting(null);
      notify(t('configurations.events.deleted'), 'success');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.code === 'EVENT_IN_USE')) {
        setDeleteError(t('errors.EVENT_IN_USE'));
      } else {
        setDeleteError(err instanceof Error ? err.message : 'Failed to delete event');
      }
    }
  };

  const events = eventsQuery.data?.events ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <CardTitle>{t('configurations.events.title')}</CardTitle>
            <CardDescription>{t('configurations.events.description')}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch
                id="events-show-archived"
                checked={showArchived}
                onCheckedChange={setShowArchived}
                aria-label={t('common.showArchived')}
              />
              <label
                htmlFor="events-show-archived"
                className="cursor-pointer text-sm font-medium text-foreground"
              >
                {t('common.showArchived')}
              </label>
            </div>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('configurations.events.addEvent')}
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {eventsQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : events.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t('common.noResults')}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{ev.name}</span>
                    {ev.startsOn && (
                      <span className="text-sm text-muted-foreground">
                        {formatDate(ev.startsOn, 'UTC')}
                      </span>
                    )}
                    {ev.archivedAt && <Badge variant="outline">{t('common.archived')}</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(ev)}
                      aria-label={`Edit ${ev.name}`}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      {t('common.edit')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleArchiveToggle(ev)}
                      aria-label={`${ev.archivedAt ? 'Unarchive' : 'Archive'} ${ev.name}`}
                    >
                      {ev.archivedAt ? (
                        <>
                          <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                          {t('common.unarchive')}
                        </>
                      ) : (
                        <>
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          {t('common.archive')}
                        </>
                      )}
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setDeleting(ev);
                        setDeleteError(null);
                      }}
                      aria-label={`Delete ${ev.name}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t('common.delete')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>
            {editing ? t('configurations.events.editEvent') : t('configurations.events.addEvent')}
          </DialogTitle>
          <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-4">
            {formError && <Alert variant="error">{formError}</Alert>}
            <div className="space-y-1.5">
              <Label htmlFor="event-name-input">{t('configurations.events.nameLabel')}</Label>
              <Input
                id="event-name-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={140}
              />
            </div>
            <Field
              id="event-start"
              label={t('configurations.events.startsOn')}
              hint={t('configurations.events.startsOnHint')}
            >
              <Input
                id="event-start"
                type="date"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={createEvent.isPending || updateEvent.isPending}>
                {editing ? t('common.save') : t('common.create')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogTitle>{t('configurations.events.deleteTitle')}</DialogTitle>
          <DialogDescription>
            {t('configurations.events.deleteDescription', { name: deleting?.name ?? '' })}
          </DialogDescription>
          {deleteError && (
            <Alert variant="error" className="mt-4">
              {deleteError}
            </Alert>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleDeleteConfirm()}
              disabled={deleteEvent.isPending}
            >
              {t('common.delete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
