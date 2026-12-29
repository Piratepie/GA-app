import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { apiUrl } from '@/lib/basePath';
import { apiUploadImage } from '@/lib/uploads';
import { useAttempt } from '@/lib/useAttempt';
import { Button } from './button';
import { ErrorAlert } from './error-alert';
import { Field } from './field';
import { Input } from './input';

/** Uploads one picture at once and keeps its id. */
export function ImageField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null;
  onChange: (imageMediaId: string | null) => void;
}) {
  const { t } = useTranslation();
  const { isBusy, error, attempt } = useAttempt();

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await attempt(async () => onChange((await apiUploadImage(file)).id));
  };

  return (
    <div className="space-y-3">
      <Field id={id} label={label} {...(isBusy ? { hint: t('attachments.uploading') } : {})}>
        <Input
          id={id}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          disabled={isBusy}
          onChange={(event) => void upload(event)}
        />
      </Field>
      {value && (
        <div className="flex items-center gap-3">
          <img
            src={apiUrl(`/media/images/${value}?thumb=true`)}
            alt=""
            className="h-20 w-20 rounded-lg object-cover"
          />
          <Button size="sm" variant="outline" onClick={() => onChange(null)}>
            {t('common.removeImage')}
          </Button>
        </div>
      )}
      <ErrorAlert error={error} />
    </div>
  );
}
