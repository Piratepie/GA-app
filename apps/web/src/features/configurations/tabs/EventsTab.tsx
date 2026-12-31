import type { GaEventDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { EditButton } from '@/components/ui/edit-button';
import { EmptyState } from '@/components/ui/empty-state';
import { TextField } from '@/components/ui/fields';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Cell, RowActions, Rows, RowTitle } from '@/components/ui/rows';
import { useAuth } from '@/lib/AuthContext';
import { IS_REHEARSAL } from '@/lib/basePath';
import { formatDate } from '@/lib/dates';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { ArchivableDialog, ArchivableHead } from '../Archivable';
import { useArchiveEvent, useDeleteEvent, useEvents, useSaveEvent } from '../queries';

export function EventsTab() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { event: current } = useCurrentEvent();
  const [showsArchived, setShowsArchived] = useState(false);
  const { data, error } = useEvents(showsArchived);
  const [form, setForm] = useState<GaEventDto | 'new' | null>(null);

  return (
    <div className="space-y-5">
      <ArchivableHead
        kind="events"
        showsArchived={showsArchived}
        onShowArchived={setShowsArchived}
        onAdd={() => setForm('new')}
      >
        {!IS_REHEARSAL && can('rehearsal.manage') && (
          <Link to="/configurations?tab=rehearsal" className={buttonVariants({ variant: 'ghost' })}>
            {t('configurations.sections.rehearsal.title')}
          </Link>
        )}
      </ArchivableHead>
      {!data && <NotLoaded error={error} />}
      {data?.events.length === 0 && <EmptyState>{t('common.noResults')}</EmptyState>}
      <Rows
        items={data?.events ?? []}
        names={[t('columns.event'), t('columns.starts'), t('columns.status'), '']}
        columns="lg:grid-cols-[minmax(0,1fr)_10rem_8rem_3rem]"
      >
        {(event) => (
          <>
            <RowTitle>{event.name}</RowTitle>
            <Cell>
              {event.startsOn
                ? formatDate(event.startsOn, 'UTC')
                : !event.archivedAt && t('configurations.events.noStart')}
            </Cell>
            <Cell>
              {event.archivedAt && <Badge variant="outline">{t('common.archived')}</Badge>}
              {event.id === current?.id && (
                <Badge variant="success">{t('configurations.events.current')}</Badge>
              )}
            </Cell>
            <RowActions>
              <EditButton name={event.name} onClick={() => setForm(event)} />
            </RowActions>
          </>
        )}
      </Rows>
      {form && <EventDialog event={form === 'new' ? null : form} onClose={() => setForm(null)} />}
    </div>
  );
}

function EventDialog({ event, onClose }: { event: GaEventDto | null; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(event?.name ?? '');
  const [startsOn, setStartsOn] = useState(event?.startsOn ?? '');
  return (
    <ArchivableDialog
      kind="events"
      entry={event}
      input={{ name: name.trim(), startsOn: startsOn || null }}
      save={useSaveEvent(event?.id ?? null)}
      archive={useArchiveEvent()}
      remove={useDeleteEvent()}
      onClose={onClose}
    >
      <TextField
        id="event-name-input"
        label={t('configurations.events.nameLabel')}
        value={name}
        onChange={setName}
        required
        maxLength={140}
      />
      <TextField
        id="event-start"
        label={t('configurations.events.startsOn')}
        hint={t('configurations.events.startsOnHint')}
        type="date"
        value={startsOn}
        onChange={setStartsOn}
      />
    </ArchivableDialog>
  );
}
