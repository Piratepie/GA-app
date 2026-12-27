import type { CalendarEntryDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { ActionBar } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RichText } from '@/components/ui/rich-text';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCalendarEntry, useDeleteCalendarEntry } from './api';
import { ItemFacts, LinkList, TypeBadge } from './components';
import { daysOf } from './days';
import { itemTitle } from './items';

export function CalendarEntryPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const { data, error } = useCalendarEntry(id);

  if (!data) return <PageNotLoaded error={error} />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={itemTitle(data, t)}
        back={{
          to: `/calendar?day=${daysOf(data, config.timezone).first}`,
          label: t('calendar.back'),
        }}
        badges={<TypeBadge type={data.type} />}
      >
        {can('calendar.manage') && data.source === 'MANUAL' && <ManagerActions entry={data} />}
      </PageHeader>
      <Card className="space-y-5 p-5 sm:p-8">
        <ItemFacts item={data} />
        {data.description && <RichText html={data.description} />}
        {data.links.length > 0 && (
          <section aria-labelledby="entry-links">
            <h2 id="entry-links" className="font-semibold">
              {t('calendar.links.title')}
            </h2>
            <LinkList links={data.links} />
          </section>
        )}
      </Card>
    </div>
  );
}

function ManagerActions({ entry }: { entry: CalendarEntryDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useDeleteCalendarEntry(entry.id);
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <>
      <ActionBar
        label={t('calendar.manage')}
        more={[
          { label: t('common.delete'), onSelect: () => setIsDeleting(true), isDestructive: true },
        ]}
      >
        <Link to={`/calendar/${entry.id}/edit`} className={buttonVariants({ variant: 'outline' })}>
          {t('common.edit')}
        </Link>
      </ActionBar>
      <ConfirmDialog
        open={isDeleting}
        title={t('dashboard.deleteTitle', { name: entry.name })}
        description={t('dashboard.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setIsDeleting(false)}
        onConfirm={async () => {
          await remove.mutateAsync();
          navigate('/calendar');
        }}
      />
    </>
  );
}
