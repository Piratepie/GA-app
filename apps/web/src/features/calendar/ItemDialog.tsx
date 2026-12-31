import { type CalendarItemDto, CalendarSource } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { NotLoaded } from '@/components/ui/not-loaded';
import { RichText } from '@/components/ui/rich-text';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ItemFacts, LinkList, TypeBadge } from './components';
import { itemPath } from './domain/itemPath';
import { DeleteEntryDialog, EntryActions } from './EntryActions';
import { itemTitle } from './items';
import { useCalendarEntry } from './queries';

/** All about one item, without leaving the month. */
export function ItemDialog({ item, onClose }: { item: CalendarItemDto; onClose: () => void }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const [isDeleting, setIsDeleting] = useState(false);
  // What the team or a Google Calendar wrote is complete here. The rest is about another page.
  const isWritten = item.source === CalendarSource.MANUAL || item.source === CalendarSource.GOOGLE;
  const path = isWritten ? null : itemPath(item, config);
  const canChange = item.source === CalendarSource.MANUAL && can('calendar.manage');
  if (isDeleting) {
    return (
      <DeleteEntryDialog entry={item} onDeleted={onClose} onClose={() => setIsDeleting(false)} />
    );
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        bodyClassName="space-y-4"
        footer={
          (path || canChange) && (
            <div className="flex flex-wrap justify-end gap-2">
              {canChange && <EntryActions entry={item} onDelete={() => setIsDeleting(true)} />}
              {path && (
                <Link to={path} className={buttonVariants()}>
                  {t('calendar.open')}
                </Link>
              )}
            </div>
          )
        }
      >
        <div className="space-y-2 pe-8">
          <TypeBadge type={item.type} />
          <DialogTitle className="wrap-anywhere">{itemTitle(item, t)}</DialogTitle>
        </div>
        <ItemFacts item={item} />
        {isWritten && <Description id={item.id} />}
        {item.links.length > 0 && <LinkList links={item.links} />}
      </DialogContent>
    </Dialog>
  );
}

function Description({ id }: { id: string }) {
  const { data, error } = useCalendarEntry(id);
  if (!data) return <NotLoaded error={error} className="h-6" />;
  return data.description ? <RichText html={data.description} /> : null;
}
