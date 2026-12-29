import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { Alert } from '@/components/ui/alert';
import { EditButton } from '@/components/ui/edit-button';
import { RichText } from '@/components/ui/rich-text';
import { useAuth } from '@/lib/AuthContext';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useLegalDocument } from './queries';

export function LegalDocumentPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const { config } = usePublicConfig();
  const { data, error } = useLegalDocument(id);

  if (!data) return <PageNotLoaded error={error} />;
  return (
    <article className="space-y-4 *:not-first:max-w-4xl sm:space-y-5">
      <PageHeader
        title={data.title}
        back={{ to: '/legal', label: t('legal.back') }}
        intro={t('legal.updated', { date: formatDate(data.updatedAt, config.timezone) })}
        actions={isAdmin && <EditButton to={`/legal/${data.id}/edit`} />}
      />
      {!data.isPublished && <Alert variant="warning">{t('legal.draftNotice')}</Alert>}
      {data.url ? (
        <a
          href={data.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-14 w-fit max-w-full items-center gap-3 rounded-control border border-border bg-background px-4 py-3 font-medium wrap-anywhere text-accent-foreground underline-offset-4 hover:bg-surface hover:underline"
        >
          <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
          {data.url}
        </a>
      ) : (
        data.content && (
          <div>
            <div className="max-w-[72ch]">
              <RichText html={data.content} />
            </div>
          </div>
        )
      )}
    </article>
  );
}
