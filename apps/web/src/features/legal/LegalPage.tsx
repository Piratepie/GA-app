import type { LegalDocumentSummaryDto } from '@ga-app/shared';
import { ArrowDown, ArrowUp, ExternalLink, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDeleteLegalDocument, useLegalDocuments, useSwapLegalDocuments } from './api';

export function LegalPage() {
  const { t } = useTranslation();
  const { isAdmin } = useAuth();
  const { config } = usePublicConfig();
  const errorMessage = useErrorMessage();
  const { data, error, isLoading } = useLegalDocuments();
  const remove = useDeleteLegalDocument();
  const [deleting, setDeleting] = useState<LegalDocumentSummaryDto | null>(null);
  const documents = data?.documents ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('legal.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('legal.intro')}</p>
        </div>
        {isAdmin && (
          <Link to="/legal/new" className={buttonVariants({ size: 'sm' })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('legal.new')}
          </Link>
        )}
      </div>
      {isLoading && <Skeleton className="h-24 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data && documents.length === 0 && !config.privacyPolicyUrl && (
        <p className="py-2 text-sm text-muted-foreground">{t('legal.empty')}</p>
      )}
      {(documents.length > 0 || config.privacyPolicyUrl) && (
        <Card>
          <ul className="divide-y divide-border">
            {config.privacyPolicyUrl && (
              <li className="px-4 py-1">
                <DocumentLink url={config.privacyPolicyUrl}>{t('auth.privacyPolicy')}</DocumentLink>
              </li>
            )}
            {documents.map((document, index) => (
              <li key={document.id} className="px-4 py-1">
                <DocumentLink url={document.url} to={`/legal/${document.id}`}>
                  {document.title}
                </DocumentLink>
                <p className="flex flex-wrap items-center gap-2 pb-2 text-xs text-muted-foreground">
                  {!document.isPublished && <Badge variant="outline">{t('legal.draft')}</Badge>}
                  {t('legal.updated', { date: formatDate(document.updatedAt, config.timezone) })}
                </p>
                {isAdmin && (
                  <DocumentActions
                    document={document}
                    previous={documents[index - 1]}
                    next={documents[index + 1]}
                    onDelete={() => setDeleting(document)}
                  />
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {config.supportEmail && (
        <p className="text-sm text-muted-foreground">
          {t('legal.questions')}{' '}
          <a href={`mailto:${config.supportEmail}`} className="break-words underline">
            {config.supportEmail}
          </a>
        </p>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('dashboard.deleteTitle', { name: deleting?.title ?? '' })}
        description={t('dashboard.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setDeleting(null)}
        onConfirm={() => (deleting ? remove.mutateAsync(deleting.id) : Promise.resolve())}
      />
    </div>
  );
}

/** To the address when there is one, otherwise to the page in the app. */
function DocumentLink({
  url,
  to = '',
  children,
}: {
  url: string | null;
  to?: string;
  children: ReactNode;
}) {
  const Icon = url ? ExternalLink : FileText;
  const className =
    'flex min-h-11 items-center gap-2 text-sm font-medium text-esn-cyan-text underline-offset-4 hover:underline';
  const content = (
    <>
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </>
  );
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
      {content}
    </a>
  ) : (
    <Link to={to} className={className}>
      {content}
    </Link>
  );
}

function DocumentActions({
  document,
  previous,
  next,
  onDelete,
}: {
  document: LegalDocumentSummaryDto;
  previous: LegalDocumentSummaryDto | undefined;
  next: LegalDocumentSummaryDto | undefined;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const swap = useSwapLegalDocuments();
  const swapWith = (other: LegalDocumentSummaryDto | undefined) => {
    if (!other) return;
    swap.mutate(
      { id: document.id, otherDocumentId: other.id },
      { onError: (err) => notify(errorMessage(err), 'error') },
    );
  };
  const name = document.title;
  return (
    <div className="flex gap-2 pb-2">
      <Button
        size="icon"
        variant="outline"
        aria-label={t('dashboard.links.up', { name })}
        disabled={!previous || swap.isPending}
        onClick={() => swapWith(previous)}
      >
        <ArrowUp className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button
        size="icon"
        variant="outline"
        aria-label={t('dashboard.links.down', { name })}
        disabled={!next || swap.isPending}
        onClick={() => swapWith(next)}
      >
        <ArrowDown className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Link
        to={`/legal/${document.id}/edit`}
        aria-label={t('dashboard.editItem', { name })}
        className={buttonVariants({ size: 'icon', variant: 'outline' })}
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Link>
      <Button
        size="icon"
        variant="outline"
        aria-label={t('dashboard.deleteItem', { name })}
        onClick={onDelete}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
