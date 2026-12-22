import type { CommunicationSummaryDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useCommunications } from './api';
import { SectionHeader, YearSelect } from './SectionHeader';

export function CommunicationsSection({ editing }: { editing: boolean }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [year, setYear] = useState('');
  const { data, error, isLoading } = useCommunications(year);

  return (
    <section aria-labelledby="communications" className="space-y-3">
      <SectionHeader id="communications" title={t('dashboard.communications.title')}>
        {data && (
          <YearSelect
            label={t('dashboard.communications.show')}
            currentLabel={t('dashboard.current')}
            years={data.years}
            value={year}
            onChange={setYear}
          />
        )}
        {editing && (
          <Link
            to="/communications/new"
            aria-label={t('dashboard.communications.new')}
            className={buttonVariants({ size: 'sm' })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('dashboard.add')}
          </Link>
        )}
      </SectionHeader>
      {isLoading && <Skeleton className="h-40 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data?.communications.length === 0 && (
        <p className="py-6 text-sm text-muted-foreground">{t('dashboard.communications.empty')}</p>
      )}
      <ul className="grid gap-3">
        {data?.communications.map((communication) => (
          <li key={communication.id}>
            <CommunicationCard communication={communication} editing={editing} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CommunicationCard({
  communication,
  editing,
}: {
  communication: CommunicationSummaryDto;
  editing: boolean;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { id, name, brief, date, eventName, thumbnailUrl, archivedAt } = communication;
  return (
    <Card className="relative flex gap-4 p-4 transition-colors hover:border-primary">
      {thumbnailUrl && (
        <img
          src={thumbnailUrl}
          alt=""
          className="h-20 w-20 shrink-0 rounded-lg object-cover sm:h-24 sm:w-32"
        />
      )}
      <div className="min-w-0 space-y-1">
        <h3 className="font-semibold break-words">
          <Link to={`/communications/${id}`} className="after:absolute after:inset-0">
            {name}
          </Link>
        </h3>
        <p className="text-xs text-muted-foreground">
          {formatDate(date, config.timezone)}
          {eventName && `, ${eventName}`}
        </p>
        {brief && <p className="text-sm break-words">{brief}</p>}
        {archivedAt && <Badge>{t('common.archived')}</Badge>}
        {editing && (
          <Link
            to={`/communications/${id}/edit`}
            aria-label={t('dashboard.editItem', { name })}
            className={`relative ${buttonVariants({ size: 'sm', variant: 'outline' })}`}
          >
            {t('common.edit')}
          </Link>
        )}
      </div>
    </Card>
  );
}
