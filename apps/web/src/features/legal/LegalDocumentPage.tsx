import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RichText } from '@/components/ui/rich-text';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/AuthContext';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useLegalDocument } from './api';

export function LegalDocumentPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const { data, error } = useLegalDocument(id);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/legal" className="inline-flex min-h-11 items-center text-sm underline">
        {t('legal.back')}
      </Link>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {!data && !error && <Skeleton className="h-64 w-full" />}
      {data && (
        <>
          {!data.isPublished && <Alert variant="warning">{t('legal.draftNotice')}</Alert>}
          <Card className="space-y-5 p-5">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold tracking-tight break-words">{data.title}</h1>
              <p className="text-sm text-muted-foreground">
                {t('legal.updated', { date: formatDate(data.updatedAt, config.timezone) })}
              </p>
            </div>
            {isAdmin && (
              <Link
                to={`/legal/${data.id}/edit`}
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                {t('common.edit')}
              </Link>
            )}
            {data.url ? (
              <a
                href={data.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block break-words text-esn-cyan-text underline"
              >
                {data.url}
              </a>
            ) : (
              <RichText html={data.content} />
            )}
          </Card>
        </>
      )}
    </div>
  );
}
