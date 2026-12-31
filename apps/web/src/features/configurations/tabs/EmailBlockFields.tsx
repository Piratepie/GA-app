import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/ui/field';
import { TextField } from '@/components/ui/fields';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import type { EmailBlock } from '../domain/emailBlocks';
import { SettingChoice } from '../SettingChoice';

/** One text or button of the e-mail at a time. */
export function EmailBlockFields({
  id,
  blocks,
  edits,
  onEdit,
}: {
  id: string;
  blocks: EmailBlock[];
  /** By the place where a block starts. */
  edits: Record<number, string>;
  onEdit: (start: number, text: string) => void;
}) {
  const { t } = useTranslation();
  const [active, setActive] = useState('0');
  const block = blocks[Number(active)];
  if (!block) {
    return (
      <p className="text-sm text-muted-foreground">{t('configurations.emails.customLayout')}</p>
    );
  }
  return (
    <>
      {blocks.length > 1 && (
        <Field id={`${id}-block`} label={t('configurations.emails.block')}>
          <SettingChoice
            id={`${id}-block`}
            value={active}
            onChange={setActive}
            options={blocks.map(({ text, kind }, index) => ({
              value: String(index),
              label: t(
                kind === 'button'
                  ? 'configurations.emails.buttonChoice'
                  : 'configurations.emails.textChoice',
                { number: index + 1, text: text.length > 45 ? `${text.slice(0, 45)}…` : text },
              ),
            }))}
          />
        </Field>
      )}
      <div key={block.start}>
        {block.kind === 'button' ? (
          <TextField
            id={`${id}-button`}
            label={t('configurations.emails.buttonLabel')}
            value={edits[block.start] ?? block.text}
            onChange={(text) => onEdit(block.start, text)}
          />
        ) : (
          <RichTextEditor
            label={t('configurations.emails.blockText')}
            allowImages={false}
            value={edits[block.start] ?? block.html}
            onChange={(html) => onEdit(block.start, html)}
          />
        )}
      </div>
    </>
  );
}
