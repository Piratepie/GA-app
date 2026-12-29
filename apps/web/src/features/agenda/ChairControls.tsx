import type { AgendaDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { SelectField, TextField, toNumberOptions } from '@/components/ui/fields';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { formatClock } from '@/lib/formatClock';
import type { AgendaMutation } from './queries';

const LIMITS = [30, 60, 90, 120, 180, 300, 600] as const;

/** A speaking time in words, for the chair. */
function useLimitText() {
  const { t } = useTranslation();
  return (seconds: number | null) =>
    seconds ? t('agenda.limit', { time: formatClock(seconds) }) : t('agenda.noLimit');
}

/** What the chair changes now and then: who may join the list, how long, and adding somebody. */
export function ChairControls({ agenda, change }: { agenda: AgendaDto; change: AgendaMutation }) {
  const { t } = useTranslation();
  const limitText = useLimitText();
  const [name, setName] = useState('');

  const addByName = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      { action: 'requestFloor', input: { type: 'SPEAK', name } },
      { onSuccess: () => setName('') },
    );
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="flex items-center gap-3">
        <Switch
          id="speakers-open"
          checked={agenda.isListOpen}
          onCheckedChange={(isListOpen) =>
            change.mutate({ action: 'settings', input: { isListOpen } })
          }
        />
        <Label htmlFor="speakers-open">{t('agenda.listOpen')}</Label>
      </div>
      <SelectField
        id="speaking-time"
        label={t('agenda.speakingTime')}
        value={String(agenda.speakingSeconds ?? '')}
        onChange={(value) =>
          change.mutate({
            action: 'settings',
            input: { speakingSeconds: Number(value) || null },
          })
        }
        options={[{ id: '', name: limitText(null) }, ...toNumberOptions(LIMITS, limitText)]}
      />
      <form onSubmit={addByName} className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            id="speaker-name"
            label={t('agenda.addByName')}
            value={name}
            onChange={setName}
            maxLength={140}
            required
          />
        </div>
        <Button type="submit" variant="outline" disabled={change.isPending || !name.trim()}>
          {t('common.add')}
        </Button>
      </form>
    </div>
  );
}
