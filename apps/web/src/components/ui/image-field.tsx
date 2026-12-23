import { type ChangeEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiUploadImage } from '@/lib/api';
import { apiUrl } from '@/lib/basePath';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { Alert } from './alert';
import { Button } from './button';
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
  const errorMessage = useErrorMessage();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      onChange((await apiUploadImage(file)).id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      <Field id={id} label={label} {...(uploading ? { hint: t('attachments.uploading') } : {})}>
        <Input
          id={id}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          disabled={uploading}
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
      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}
