import type { EmailTemplateDto } from '@ga-app/shared';
import { type FormEvent, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { TextField } from '@/components/ui/fields';
import { useToast } from '@/components/ui/toast';
import { readEmailBlocks, writeEmailBlocks } from '../domain/emailBlocks';
import { useResetEmailTemplate, useUpdateEmailTemplate } from '../queries';
import { EmailBlockFields } from './EmailBlockFields';

export function EmailEditor({
  template,
  onDone,
}: {
  template: EmailTemplateDto;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const update = useUpdateEmailTemplate(template);
  const form = useId();
  const heading = useRef<HTMLDivElement>(null);
  const [subject, setSubject] = useState(template.subject);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [blocks] = useState(() => readEmailBlocks(template.bodyMjml));
  const edit = (start: number, text: string) => setEdits((all) => ({ ...all, [start]: text }));
  const bodyMjml = useMemo(
    () => writeEmailBlocks(template.bodyMjml, blocks, edits),
    [template.bodyMjml, blocks, edits],
  );
  const dirty = subject !== template.subject || bodyMjml !== template.bodyMjml;

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || update.isPending) return;
    update.mutate(
      { subject, bodyMjml },
      {
        onSuccess: () => {
          notify(t('configurations.emails.templateSaved'), 'success');
          onDone();
        },
      },
    );
  };

  return (
    <DialogContent
      className="max-w-3xl"
      bodyClassName="space-y-4 sm:p-6"
      initialFocus={heading}
      header={
        <div ref={heading} tabIndex={-1} className="outline-none">
          <DialogTitle>
            {t('configurations.emails.editTitle', { title: template.title })}
          </DialogTitle>
          <DialogDescription>{template.description}</DialogDescription>
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ResetButton template={template} disabled={update.isPending} onDone={onDone} />
          <Button
            form={form}
            type="submit"
            disabled={!dirty || !subject.trim() || update.isPending}
          >
            {t(update.isPending ? 'common.saving' : 'configurations.emails.saveTemplate')}
          </Button>
        </div>
      }
    >
      <ErrorAlert error={update.error} />
      <form id={form} onSubmit={save} className="space-y-3">
        <TextField
          id={`${form}-subject`}
          label={t('configurations.emails.subjectLabel')}
          value={subject}
          maxLength={300}
          required
          onChange={setSubject}
        />
        <EmailBlockFields id={form} blocks={blocks} edits={edits} onEdit={edit} />
        {template.availableVariables.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t('configurations.emails.variablesHint')}{' '}
            {template.availableVariables.map((variable) => (
              <code
                key={variable}
                className="me-2 inline-block text-foreground"
              >{`{{${variable}}}`}</code>
            ))}
          </p>
        )}
      </form>
    </DialogContent>
  );
}

/** Back to the text that the app came with. */
function ResetButton({
  template,
  disabled,
  onDone,
}: {
  template: EmailTemplateDto;
  disabled: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const reset = useResetEmailTemplate(template);
  const [isAsking, setIsAsking] = useState(false);
  return (
    <>
      <Button variant="ghost" onClick={() => setIsAsking(true)} disabled={disabled}>
        {t('configurations.emails.resetDefault')}
      </Button>
      <ConfirmDialog
        open={isAsking}
        title={t('configurations.emails.resetConfirmTitle')}
        description={t('configurations.emails.resetConfirmDescription')}
        confirmLabel={t('configurations.emails.resetDefault')}
        destructive
        onClose={() => setIsAsking(false)}
        onConfirm={async () => {
          await reset.mutateAsync(undefined);
          notify(t('configurations.emails.templateReset'), 'success');
          onDone();
        }}
      />
    </>
  );
}
