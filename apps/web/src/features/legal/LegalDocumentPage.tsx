import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RichText } from '@/components/ui/rich-text';
import { useAuth } from '@/lib/AuthContext';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useLegalDocument } from './api';

export function LegalDocumentPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const { config } = usePublicConfig();
  const { data, error } = useLegalDocument(id);

  if (!data) return <PageNotLoaded error={error} />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={data.title}
        back={{ to: '/legal', label: t('legal.back') }}
        intro={t('legal.updated', { date: formatDate(data.updatedAt, config.timezone) })}
      >
        {isAdmin && (
          <Link to={`/legal/${data.id}/edit`} className={buttonVariants({ variant: 'outline' })}>
            {t('common.edit')}
          </Link>
        )}
      </PageHeader>
      {!data.isPublished && <Alert variant="warning">{t('legal.draftNotice')}</Alert>}
      <Card className="space-y-5 p-5">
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
    </div>
  );
}
