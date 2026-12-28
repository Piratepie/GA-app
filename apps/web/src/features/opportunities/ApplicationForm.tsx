import type { ApplicationDto, OpportunityDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { apiUploadAttachment } from '@/lib/api';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useUnsavedGuard } from '@/lib/useUnsavedGuard';
import { useSaveApplication } from './api';

/** Applies for an opportunity, or changes an application that was rejected. */
export function ApplicationForm({
  opportunity,
  application,
  onDone,
}: {
  opportunity: OpportunityDto;
  application?: ApplicationDto;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { markChanged } = useUnsavedGuard();
  const errorMessage = useErrorMessage();
  const save = useSaveApplication(opportunity.id, application?.id);
  const [motivation, setMotivation] = useState(application?.motivation ?? '');
  const [files, setFiles] = useState<Record<string, File>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previous = new Map(
    application?.attachments.map((file) => [file.expectedAttachmentName, file]),
  );

  // Fixed when the form opens, so that a change to the call cannot make a document public unnoticed
  const [publicNames] = useState(
    () =>
      new Set(
        opportunity.expectedAttachments
          .filter(({ name, isPublic }) => isPublic && previous.get(name)?.isPublic !== false)
          .map((file) => file.name),
      ),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const attachments = new Map(
        [...previous].map(([name, file]) => [name, file.mediaFileId] as const),
      );
      for (const [name, file] of Object.entries(files)) {
        attachments.set(name, (await apiUploadAttachment(file, 'PRIVATE_ATTACHMENT')).id);
      }
      await save.mutateAsync({
        motivation,
        attachments: [...attachments].map(([expectedAttachmentName, mediaFileId]) => ({
          expectedAttachmentName,
          mediaFileId,
          isPublic: publicNames.has(expectedAttachmentName),
        })),
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onInput={markChanged} className="space-y-4" onSubmit={(event) => void submit(event)}>
      <Field id="application-motivation" label={t('opportunities.motivation')}>
        <Textarea
          id="application-motivation"
          className="min-h-40"
          value={motivation}
          onChange={(event) => setMotivation(event.target.value)}
          required
          maxLength={20_000}
        />
      </Field>
      {opportunity.expectedAttachments.map(({ name, required }, index) => {
        const existing = previous.get(name);
        const label = required ? name : t('opportunities.optionalFile', { name });
        return (
          <Field
            key={name}
            id={`application-file-${index}`}
            label={t(
              publicNames.has(name) ? 'opportunities.publicFile' : 'opportunities.privateFile',
              {
                name: label,
              },
            )}
            {...(existing
              ? { hint: t('opportunities.keepsFile', { name: existing.originalName }) }
              : {})}
          >
            <Input
              id={`application-file-${index}`}
              type="file"
              required={required && !existing}
              onChange={(event) => {
                const file = event.target.files?.[0];
                setFiles(({ [name]: _replaced, ...rest }) =>
                  file ? { ...rest, [name]: file } : rest,
                );
              }}
            />
          </Field>
        );
      })}
      <p className="text-xs text-muted-foreground">{t('opportunities.privacy')}</p>
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {t(application ? 'opportunities.resubmit' : 'opportunities.send')}
        </Button>
      </div>
    </form>
  );
}
