import { CalendarSource } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { ItemHeader } from '@/components/layout/ItemHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Section } from '@/components/layout/Section';
import { RichText } from '@/components/ui/rich-text';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ItemFacts, LinkList, TypeBadge } from './components';
import { daysOf } from './days';
import { DeleteEntryDialog, EntryActions } from './EntryActions';
import { itemTitle } from './items';
import { useCalendarEntry } from './queries';

export function CalendarEntryPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const { data, error } = useCalendarEntry(id);

  if (!data) return <PageNotLoaded error={error} />;
  return (
    <div className="space-y-5 *:not-first:max-w-3xl">
      <ItemHeader
        title={itemTitle(data, t)}
        back={{
          to: `/calendar?day=${daysOf(data, config.timezone).first}`,
          label: t('calendar.back'),
        }}
        badges={<TypeBadge type={data.type} />}
        actions={
          can('calendar.manage') &&
          data.source === CalendarSource.MANUAL && (
            <EntryActions entry={data} onDelete={() => setIsDeleting(true)} />
          )
        }
      />
      <div>
        <ItemFacts item={data} />
      </div>
      {data.description && (
        <div>
          <RichText html={data.description} />
        </div>
      )}
      {data.links.length > 0 && (
        <Section title={t('calendar.links.title')}>
          <LinkList links={data.links} />
        </Section>
      )}
      {isDeleting && (
        <DeleteEntryDialog
          entry={data}
          onDeleted={() => navigate('/calendar')}
          onClose={() => setIsDeleting(false)}
        />
      )}
    </div>
  );
}
