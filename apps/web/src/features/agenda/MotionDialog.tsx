import {
  type AgendaDto,
  MOTIONS_WITH_REQUIRED_TEXT,
  type MotionKind,
  MotionKindSchema,
} from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { useChangeAgenda } from './api';

export function MotionDialog({
  agenda,
  change,
  onClose,
}: {
  agenda: AgendaDto;
  change: ReturnType<typeof useChangeAgenda>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<MotionKind | null>(null);
  const [text, setText] = useState('');
  const [name, setName] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!kind) return;
    change.mutate(
      { action: 'propose', input: { kind, text, ...(name.trim() ? { name } : {}) } },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('agenda.motions.propose')}</DialogTitle>
        <DialogDescription>{t('agenda.motions.intro')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">{t('agenda.motions.kind')}</legend>
            {MotionKindSchema.options.map((option) => {
              const isImpossible = option === 'CLOSE_LIST' && !agenda.isListOpen;
              return (
                <label
                  key={option}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-input-border px-3 py-2 has-checked:border-primary has-checked:bg-surface has-disabled:cursor-default has-disabled:text-muted-foreground"
                >
                  <input
                    type="radio"
                    name="motion-kind"
                    className="h-4 w-4 shrink-0"
                    value={option}
                    checked={kind === option}
                    disabled={isImpossible}
                    required
                    onChange={() => setKind(option)}
                  />
                  <span>
                    {t(`agenda.motions.kinds.${option}`)}
                    {isImpossible && ` (${t('agenda.listClosed')})`}
                  </span>
                </label>
              );
            })}
          </fieldset>
          {kind === 'EXCLUDE' && <Alert variant="info">{t('agenda.motions.excludeHint')}</Alert>}
          {kind && (
            <Field id="motion-text" label={t(`agenda.motions.textLabels.${kind}`)}>
              <Textarea
                id="motion-text"
                className="min-h-20"
                value={text}
                onChange={(event) => setText(event.target.value)}
                required={MOTIONS_WITH_REQUIRED_TEXT.includes(kind)}
                maxLength={1000}
              />
            </Field>
          )}
          {agenda.canManage && (
            <Field
              id="motion-name"
              label={t('agenda.motions.name')}
              hint={t('agenda.motions.nameHint')}
            >
              <Input
                id="motion-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={140}
              />
            </Field>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={change.isPending || !kind}>
              {t('agenda.motions.send')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
