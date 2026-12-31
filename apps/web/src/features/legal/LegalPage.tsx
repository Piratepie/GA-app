import type { LegalDocumentSummaryDto } from '@ga-app/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EditorLink } from '@/components/layout/editor-route';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { Directory, DirectoryEntry } from '@/components/ui/directory';
import { EmptyState } from '@/components/ui/empty-state';
import { NotLoaded } from '@/components/ui/not-loaded';
import { SortActions } from '@/components/ui/sort-actions';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useDeleteLegalDocument, useLegalDocuments, useSwapLegalDocument } from './queries';

export function LegalPage() {
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const { config } = usePublicConfig();
  const { data, error } = useLegalDocuments();
  const remove = useDeleteLegalDocument();
  const [deleting, setDeleting] = useState<LegalDocumentSummaryDto | null>(null);
  const documents = data?.documents ?? [];

  return (
    <Page isOverview>
      <PageHeader
        title={t('legal.title')}
        actions={
          isAdmin && (
            <EditorLink to="/legal/new" className={buttonVariants()}>
              <Plus className="size-4" aria-hidden="true" />
              {t('legal.new')}
            </EditorLink>
          )
        }
      />
      {!data && <NotLoaded error={error} className="h-24" />}
      {data && documents.length === 0 && !config.privacyPolicyUrl && (
        <EmptyState>{t('legal.empty')}</EmptyState>
      )}
      <Directory
        items={[
          ...(config.privacyPolicyUrl
            ? [{ id: 'policy', title: t('auth.privacyPolicy'), url: config.privacyPolicyUrl }]
            : []),
          ...documents,
        ]}
      >
        {(entry) => {
          const index = documents.findIndex(({ id }) => id === entry.id);
          const document = documents[index];
          return (
            <DirectoryEntry
              title={entry.title}
              {...(entry.url ? { url: entry.url } : { to: `/legal/${entry.id}` })}
              actions={
                isAdmin &&
                document && (
                  <DocumentActions
                    document={document}
                    previousId={documents[index - 1]?.id}
                    nextId={documents[index + 1]?.id}
                    onDelete={() => setDeleting(document)}
                  />
                )
              }
            >
              {document && !document.isPublished && <Badge>{t('legal.draft')}</Badge>}
            </DirectoryEntry>
          );
        }}
      </Directory>
      {(config.legalEntityName || config.supportEmail) && (
        <footer className="space-y-1 py-1 text-sm wrap-anywhere text-muted-foreground">
          {config.legalEntityName && (
            <p className="font-semibold text-foreground">{config.legalEntityName}</p>
          )}
          {config.supportEmail && (
            <p>
              {t('legal.questions')}{' '}
              <a href={`mailto:${config.supportEmail}`} className="break-words underline">
                {config.supportEmail}
              </a>
            </p>
          )}
        </footer>
      )}
      {deleting && (
        <DeleteDialog
          title={t('dashboard.deleteTitle', { name: deleting.title })}
          description={t('dashboard.deleteText')}
          onClose={() => setDeleting(null)}
          onDelete={() => remove.mutateAsync(deleting.id)}
        />
      )}
    </Page>
  );
}

function DocumentActions({
  document,
  previousId,
  nextId,
  onDelete,
}: {
  document: LegalDocumentSummaryDto;
  previousId: string | undefined;
  nextId: string | undefined;
  onDelete: () => void;
}) {
  return (
    <SortActions
      name={document.title}
      previousId={previousId}
      nextId={nextId}
      swap={useSwapLegalDocument(document.id)}
      edit={{ to: `/legal/${document.id}/edit`, editor: true }}
      onDelete={onDelete}
    />
  );
}
