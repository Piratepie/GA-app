import {
  SPEAKER_CONTEXT_MAX,
  SPEAKER_TITLE_MAX,
  type SpeakerKind,
  SpeakerKindSchema,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { choiceClass } from '@/components/ui/choice';
import { LongTextField, TextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { FormTabs } from '@/components/ui/form-tabs';
import type { AgendaMutation } from './queries';

/** Joining the speakers' list. Only the kind and the title are required, to keep it quick on a phone. */
export function RequestFloorDialog({
  itemId,
  change,
  onClose,
}: {
  itemId: string | null;
  change: AgendaMutation;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // Of the moment this opened, because the chair can move on while somebody writes.
  const [askedItemId] = useState(itemId ?? undefined);
  const [kind, setKind] = useState<SpeakerKind | null>(null);
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');

  const submit = () => {
    if (!kind || !title.trim()) return;
    return change.mutateAsync({
      action: 'requestFloor',
      input: { itemId: askedItemId, kind, title, context },
    });
  };

  return (
    <FormDialog
      title={t('agenda.askFloor')}
      description={t('agenda.askIntro')}
      submitLabel={t('agenda.joinList')}
      disabled={!kind || !title.trim()}
      onSubmit={submit}
      onClose={onClose}
    >
      <FormTabs
        sections={[
          {
            id: 'basics',
            label: t('common.basics'),
            content: (
              <>
                <fieldset>
                  <legend className="mb-2 text-sm font-medium">{t('agenda.kind')}</legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {SpeakerKindSchema.options.map((option) => (
                      <label key={option} className={choiceClass}>
                        <input
                          type="radio"
                          name="speaker-kind"
                          className="h-4 w-4 shrink-0"
                          value={option}
                          checked={kind === option}
                          required
                          onChange={() => setKind(option)}
                        />
                        {t(`agenda.kindChoices.${option}`)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <TextField
                  id="floor-title"
                  label={t('agenda.subject')}
                  hint={t('agenda.subjectHint')}
                  value={title}
                  onChange={setTitle}
                  maxLength={SPEAKER_TITLE_MAX}
                  required
                />
              </>
            ),
          },
          {
            id: 'context',
            label: t('agenda.moreContext'),
            content: (
              <LongTextField
                id="floor-context"
                label={t('agenda.context')}
                hint={t('agenda.contextHint')}
                value={context}
                onChange={setContext}
                maxLength={SPEAKER_CONTEXT_MAX}
              />
            ),
          },
        ]}
      />
    </FormDialog>
  );
}
