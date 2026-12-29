import type { AttachmentInput } from '@ga-app/shared';
import { Upload, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/error-alert';
import { FileButton } from '@/components/ui/file-button';
import { Input } from '@/components/ui/input';
import { apiUploadAttachment } from '@/lib/uploads';
import { useAttempt } from '@/lib/useAttempt';

/** Uploads public files and lets the user name them. */
export function AttachmentsEditor({
  value,
  onChange,
  hint,
}: {
  value: AttachmentInput[];
  onChange: (attachments: AttachmentInput[]) => void;
  hint?: string;
}) {
  const { t } = useTranslation();
  const { isBusy, error, attempt } = useAttempt();

  const upload = async (files: File[]) => {
    const added: AttachmentInput[] = [];
    await attempt(async () => {
      for (const file of files) {
        const media = await apiUploadAttachment(file, 'PUBLIC_ATTACHMENT');
        added.push({ mediaFileId: media.id, label: file.name.replace(/\.[^.]+$/, '') });
      }
    });
    // Also when one of them failed: the ones before it are there.
    onChange([...value, ...added]);
  };

  return (
    <fieldset className="space-y-2.5">
      <legend className="mb-1 text-sm font-semibold">{t('attachments.title')}</legend>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {value.map((attachment, index) => (
        <div key={attachment.mediaFileId} className="flex gap-2">
          <Input
            aria-label={t('attachments.name', { number: index + 1 })}
            value={attachment.label}
            required
            maxLength={200}
            onChange={(event) =>
              onChange(
                value.map((item) =>
                  item === attachment ? { ...item, label: event.target.value } : item,
                ),
              )
            }
          />
          <Button
            variant="outline"
            size="icon"
            className="shrink-0"
            aria-label={t('attachments.remove', { name: attachment.label })}
            onClick={() => onChange(value.filter((item) => item !== attachment))}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <FileButton
        variant="outline"
        inputLabel={t('attachments.upload')}
        multiple
        disabled={isBusy}
        onChoose={(files) => void upload(files)}
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        {isBusy ? t('attachments.uploading') : t('attachments.upload')}
      </FileButton>
      <ErrorAlert error={error} />
    </fieldset>
  );
}
