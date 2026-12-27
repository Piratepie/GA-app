import type { CalendarEntryDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { BackLink } from '@/components/layout/BackLink';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Button, buttonVariants } from '@/components/ui/button';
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
      <BackLink to={`/calendar?day=${daysOf(data, config.timezone).first}`}>
        {t('calendar.back')}
      </BackLink>
      <Card className="space-y-5 p-5 sm:p-8">
        <header className="space-y-3">
          <TypeBadge type={data.type} />
          <h1 className="text-2xl font-bold tracking-tight break-words">{itemTitle(data, t)}</h1>
          <ItemFacts item={data} />
        </header>
        {can('calendar.manage') && data.source === 'MANUAL' && <ManagerActions entry={data} />}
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
    <fieldset className="flex flex-wrap gap-2" aria-label={t('calendar.manage')}>
      <Link
        to={`/calendar/${entry.id}/edit`}
        className={buttonVariants({ size: 'sm', variant: 'outline' })}
      >
        {t('common.edit')}
      </Link>
      <Button size="sm" variant="outline" onClick={() => setIsDeleting(true)}>
        {t('common.delete')}
      </Button>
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
    </fieldset>
  );
}
