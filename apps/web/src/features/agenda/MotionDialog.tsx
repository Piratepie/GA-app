import {
  type AgendaDto,
  MOTIONS_WITH_REQUIRED_TEXT,
  MotionKind,
  MotionKindSchema,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { choiceClass } from '@/components/ui/choice';
import { LongTextField, TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { FormTabs } from '@/components/ui/form-tabs';
import type { AgendaMutation } from './queries';

export function MotionDialog({
  agenda,
  change,
  onClose,
}: {
  agenda: AgendaDto;
  change: AgendaMutation;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<MotionKind | null>(null);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const needsText = kind !== null && MOTIONS_WITH_REQUIRED_TEXT.includes(kind);

  const submit = () => {
    if (!kind || (needsText && !text.trim())) return;
    return change.mutateAsync({
      action: 'propose',
      input: { kind, text, ...(name.trim() ? { name } : {}) },
    });
  };

  const proposal = (
    <>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{t('agenda.motions.kind')}</legend>
        {MotionKindSchema.options.map((option) => {
          const isImpossible = option === MotionKind.CLOSE_LIST && !agenda.isListOpen;
          return (
            <label key={option} className={choiceClass}>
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
      {kind === MotionKind.EXCLUDE && (
        <Alert variant="info">{t('agenda.motions.excludeHint')}</Alert>
      )}
      {kind && (
        <LongTextField
          id="motion-text"
          label={t(`agenda.motions.textLabels.${kind}`)}
          className="min-h-20"
          value={text}
          onChange={setText}
          required={needsText}
          maxLength={1000}
        />
      )}
    </>
  );

  return (
    <FormDialog
      title={t('agenda.motions.propose')}
      description={t('agenda.motions.intro')}
      submitLabel={t('agenda.motions.send')}
      disabled={!kind || (needsText && !text.trim())}
      onSubmit={submit}
      onClose={onClose}
    >
      <FormTabs
        sections={[
          { id: 'basics', label: t('common.basics'), content: proposal },
          ...(agenda.canManage
            ? [
                {
                  id: 'author',
                  label: t('agenda.motions.name'),
                  content: (
                    <TextField
                      id="motion-name"
                      label={t('agenda.motions.name')}
                      hint={t('agenda.motions.nameHint')}
                      value={name}
                      onChange={setName}
                      maxLength={140}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
    </FormDialog>
  );
}
