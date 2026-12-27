import type { GaEventDto } from '@ga-app/shared';
import { CalendarDays, Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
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
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-4">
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
        </CardHeader>

        <CardContent>
          {eventsQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : events.length === 0 ? (
            <EmptyState icon={CalendarDays}>{t('common.noResults')}</EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {events.map((ev) => (
                <li key={ev.id} className="flex items-center gap-3 py-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2 wrap-anywhere">
                    <span className="text-sm font-semibold text-foreground">{ev.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {ev.startsOn
                        ? formatDate(ev.startsOn, 'UTC')
                        : !ev.archivedAt && t('configurations.events.noStart')}
                    </span>
                    {ev.archivedAt && <Badge variant="outline">{t('common.archived')}</Badge>}
                  </div>
                  <ActionBar
                    isInRow
                    label={ev.name}
                    more={[
                      { label: t('common.edit'), onSelect: () => openEdit(ev) },
                      {
                        label: t(ev.archivedAt ? 'common.unarchive' : 'common.archive'),
                        onSelect: () => void handleArchiveToggle(ev),
                      },
                      {
                        label: t('common.delete'),
                        onSelect: () => {
                          setDeleting(ev);
                          setDeleteError(null);
                        },
                        isDestructive: true,
                      },
                    ]}
                  />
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
