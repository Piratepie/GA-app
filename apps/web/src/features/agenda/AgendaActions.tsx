import { type AgendaDto, AgendaStage } from '@ga-app/shared';
import { History, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HeaderLink } from '@/components/layout/HeaderLink';
import { ActionBar } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { apiUrl } from '@/lib/basePath';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { AgendaItemDialog } from './AgendaItemDialog';
import { ImportDialog } from './ImportDialog';
import { LiveStreamDialog } from './LiveStreamDialog';
import { PublishDialog } from './PublishDialog';
import { agendaExportUrl, useChangeAgenda } from './queries';
import { agendaDays } from './times';

interface AgendaActionsProps {
  agenda: AgendaDto;
  eventId: string;
  shownItemId: string | null;
  /** Something is different from what was published last. */
  hasChanges: boolean;
  isEditing: boolean;
  onEdit: (isEditing: boolean) => void;
}

/** What the team does with the agenda. For everybody else it only shows, without any button. */
export function AgendaActions(props: AgendaActionsProps) {
  const { t } = useTranslation();
  const { agenda, eventId, isEditing } = props;
  if (!agenda.canManage) return null;
  return (
    <>
      {!isEditing && (
        <HeaderLink
          to={`/agenda/history?event=${eventId}`}
          icon={History}
          label={t('agenda.history.button')}
          variant="outline"
        />
      )}
      <TeamActions {...props} />
    </>
  );
}

/** To edit and to publish, which is what the team does here. The rest is in the menu, in groups. */
function TeamActions({
  agenda,
  eventId,
  shownItemId,
  hasChanges,
  isEditing,
  onEdit,
}: AgendaActionsProps) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { config } = usePublicConfig();
  const [open, setOpen] = useState<
    'item' | 'stream' | 'publish' | 'hide' | 'import' | 'delete' | null
  >(null);
  const close = () => setOpen(null);
  const { items, isPublished, publication } = agenda;
  const isFinalNext =
    isPublished &&
    publication?.stage === AgendaStage.PROVISIONAL &&
    agenda.nextPublication?.stage === AgendaStage.FINAL;
  const publishLabel = t(
    `agenda.publish.${isFinalNext ? 'final' : isPublished && publication ? 'again' : 'title'}`,
  );
  // Once it is out and nothing changed, publishing is no longer the next thing to do.
  const isPublishNext =
    items.length > 0 && (!isPublished || !publication || isFinalNext || hasChanges);
  // Anything that people saw or that was discussed is on record.
  const canDelete =
    !isPublished &&
    !publication &&
    !agenda.wasChanged &&
    !items.some((item) => item.startedAt || item.isDone);

  return (
    <>
      {isEditing ? (
        <>
          <Button variant="outline" onClick={() => setOpen('import')}>
            {t('agenda.import.title')}
          </Button>
          <Button variant="outline" onClick={() => setOpen('item')}>
            <Plus className="size-4" aria-hidden="true" />
            {t('agenda.newItem')}
          </Button>
          <Button onClick={() => onEdit(false)}>{t('agenda.edit.finish')}</Button>
        </>
      ) : (
        <ActionBar
          align="end"
          label={t('agenda.manage')}
          more={[
            items.length > 0 &&
              !isPublishNext && {
                group: t('agenda.title'),
                label: publishLabel,
                onSelect: () => setOpen('publish'),
              },
            isPublished && {
              group: t('agenda.title'),
              label: t('agenda.hide'),
              onSelect: () => setOpen('hide'),
            },
            {
              group: t('agenda.title'),
              label: t('agenda.import.title'),
              onSelect: () => setOpen('import'),
            },
            items.length > 0 && {
              group: t('agenda.title'),
              label: t('agenda.export'),
              downloadHref: agendaExportUrl(eventId),
            },
            {
              group: t('agenda.inTheRoom'),
              label: t('common.showOnProjector'),
              to: `/agenda/projector?event=${eventId}`,
            },
            {
              group: t('agenda.inTheRoom'),
              label: t('agenda.amendments.title'),
              to: `/agenda?event=${eventId}&tab=questions`,
            },
            {
              group: t('agenda.inTheRoom'),
              label: t('stream.title'),
              onSelect: () => setOpen('stream'),
            },
            !config.hideVoting && {
              group: t('agenda.inTheRoom'),
              label: t('startingCountry.title'),
              to: `/voting/starting-country?event=${eventId}`,
            },
            ...(['md', 'docx'] as const).map((format) => ({
              group: t('agenda.afterwards'),
              label: t(`agenda.minutesMenu.${format}`),
              downloadHref: apiUrl(`/minutes/${eventId}?format=${format}`),
            })),
            canDelete && {
              label: t('agenda.delete.button'),
              onSelect: () => setOpen('delete'),
              isDestructive: true,
            },
          ]}
        >
          <Button variant={isPublishNext ? 'outline' : 'default'} onClick={() => onEdit(true)}>
            <Pencil className="size-4" aria-hidden="true" />
            {t('common.edit')}
          </Button>
          {isPublishNext && <Button onClick={() => setOpen('publish')}>{publishLabel}</Button>}
        </ActionBar>
      )}
      {open === 'item' && (
        <AgendaItemDialog
          eventId={eventId}
          item={null}
          // Without a time of its own, it becomes the last one of the day on the screen.
          afterItemId={agendaDays(agenda, config.timezone, shownItemId).rows.at(-1)?.item.id}
          onClose={close}
        />
      )}
      {open === 'publish' && (
        <PublishDialog agenda={agenda} eventId={eventId} hasChanges={hasChanges} onClose={close} />
      )}
      {open === 'hide' && (
        <ConfirmDialog
          open
          title={t('agenda.hideConfirm.title')}
          description={t('agenda.hideConfirm.text')}
          confirmLabel={t('agenda.hideConfirm.submit')}
          onConfirm={() =>
            change.mutateAsync({ action: 'settings', input: { isPublished: false } })
          }
          onClose={close}
        />
      )}
      {open === 'import' && <ImportDialog eventId={eventId} onClose={close} />}
      {open === 'stream' && (
        <LiveStreamDialog eventId={eventId} streamUrl={agenda.streamUrl} onClose={close} />
      )}
      {open === 'delete' && (
        <DeleteDialog
          title={t('agenda.delete.title')}
          description={t('agenda.delete.text')}
          onDelete={() => change.mutateAsync({ action: 'delete' })}
          onClose={close}
        />
      )}
    </>
  );
}
