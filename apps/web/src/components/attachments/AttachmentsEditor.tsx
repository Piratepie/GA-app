import type { AttachmentInput } from '@ga-app/shared';
import { Trash2, Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiUploadAttachment } from '@/lib/api';
import { useErrorMessage } from '@/lib/useErrorMessage';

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
  const errorMessage = useErrorMessage();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (files: File[]) => {
    setBusy(true);
    setError(null);
    const added: AttachmentInput[] = [];
    try {
      for (const file of files) {
        const media = await apiUploadAttachment(file, 'PUBLIC_ATTACHMENT');
        added.push({ mediaFileId: media.id, label: file.name.replace(/\.[^.]+$/, '') });
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      onChange([...value, ...added]);
      setBusy(false);
    }
  };

  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-4">
      <legend className="px-1 text-sm font-medium">{t('attachments.title')}</legend>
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
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <input
        ref={input}
        id={inputId}
        type="file"
        multiple
        className="hidden"
        aria-label={t('attachments.upload')}
        onChange={(event) => {
          void upload([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
      <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        <Upload className="h-4 w-4" aria-hidden="true" />
        {busy ? t('attachments.uploading') : t('attachments.upload')}
      </Button>
      {error && <Alert variant="error">{error}</Alert>}
    </fieldset>
  );
}
