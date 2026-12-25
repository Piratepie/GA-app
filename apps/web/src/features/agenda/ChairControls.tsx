import type { AgendaDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { useChangeAgenda } from './api';

const LIMITS = [30, 60, 90, 120, 180, 300, 600] as const;

/** A speaking time in words, for the chair. */
export function useLimitText() {
  const { t } = useTranslation();
  return (seconds: number | null) =>
    seconds
      ? t('agenda.limit', {
          time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
        })
      : t('agenda.noLimit');
}

/** What the chair changes now and then: who may join the list, how long, and adding somebody. */
export function ChairControls({
  agenda,
  change,
}: {
  agenda: AgendaDto;
  change: ReturnType<typeof useChangeAgenda>;
}) {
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
    <div className="space-y-4">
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
      <Field id="speaking-time" label={t('agenda.speakingTime')}>
        <Select
          id="speaking-time"
          value={agenda.speakingSeconds ?? ''}
          onChange={(event) =>
            change.mutate({
              action: 'settings',
              input: { speakingSeconds: Number(event.target.value) || null },
            })
          }
        >
          <option value="">{limitText(null)}</option>
          {LIMITS.map((seconds) => (
            <option key={seconds} value={seconds}>
              {limitText(seconds)}
            </option>
          ))}
        </Select>
      </Field>
      <form onSubmit={addByName} className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field id="speaker-name" label={t('agenda.addByName')}>
            <Input
              id="speaker-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={140}
              required
            />
          </Field>
        </div>
        <Button type="submit" variant="outline" disabled={change.isPending || !name.trim()}>
          {t('common.add')}
        </Button>
      </form>
    </div>
  );
}
