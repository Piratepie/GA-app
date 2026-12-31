import { Download, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { buttonVariants } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { FileButton } from '@/components/ui/file-button';
import { FormDialog } from '@/components/ui/form-dialog';
import { ChangeList } from './ChangeList';
import { changedItems } from './changedItems';
import { agendaExportUrl, useAgendaChanges, useChangeAgenda, usePreviewImport } from './queries';

/** An Excel file as the whole agenda. It shows what will change first. */
export function ImportDialog({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const change = useChangeAgenda(eventId);
  const { data } = useAgendaChanges(eventId);
  const {
    data: preview,
    variables: file,
    isPending,
    error,
    mutate: choose,
  } = usePreviewImport(eventId);
  const now = data?.now ?? [];
  const numOfChanges = preview ? changedItems(now, preview.items).length : 0;

  return (
    <FormDialog
      title={t('agenda.import.title')}
      description={t('agenda.import.intro')}
      className="max-w-3xl"
      submitLabel={t('agenda.import.submit')}
      disabled={!preview || !data || numOfChanges === 0}
      onSubmit={() => file && change.mutateAsync({ action: 'import', file })}
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center gap-2">
        <FileButton
          variant="outline"
          disabled={isPending}
          inputLabel={t('agenda.import.file')}
          accept=".xlsx,.csv"
          onChoose={([file]) => choose(file)}
        >
          <Upload className="size-4" aria-hidden="true" />
          {t(preview ? 'agenda.import.another' : 'agenda.import.choose')}
        </FileButton>
        <a
          className={buttonVariants({ variant: 'ghost' })}
          href={agendaExportUrl(eventId)}
          download
        >
          <Download className="size-4" aria-hidden="true" />
          {t(now.length > 0 ? 'agenda.import.current' : 'agenda.import.template')}
        </a>
      </div>
      <ErrorAlert error={error} />
      {preview && file && data && (
        <div className="space-y-3">
          <p role="status" className="text-sm">
            <span className="font-semibold wrap-anywhere">{file.name}</span>
            {' · '}
            {t('agenda.history.count', { count: numOfChanges })}
          </p>
          <ChangeList before={now} items={preview.items} />
        </div>
      )}
    </FormDialog>
  );
}
