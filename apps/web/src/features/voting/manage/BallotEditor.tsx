import { type BallotInput, type Majority, MIN_BALLOT_OPTIONS } from '@ga-app/shared';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { LongTextField, SelectField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { describeMajority } from '@/lib/describeMajority';

interface OptionDraft {
  key: number;
  label: string;
}

const toDrafts = (labels: readonly string[]): OptionDraft[] =>
  labels.map((label, key) => ({ key, label }));

export function BallotEditor({
  isNew = false,
  majorities,
  initial,
  onSave,
  onClose,
}: {
  isNew?: boolean;
  majorities: Majority[];
  initial: BallotInput;
  onSave: (ballot: BallotInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(initial.text);
  const [majorityType, setMajorityType] = useState(initial.majorityType);
  const majority = majorities.find(({ id }) => id === majorityType);
  const [options, setOptions] = useState(() => toDrafts(initial.options));
  const [isApproval, setIsApproval] = useState(initial.isApproval);

  const save = () =>
    onSave({
      text,
      majorityType,
      isApproval,
      options: options.map((option) => option.label),
    });

  return (
    <FormDialog
      title={t(isNew ? 'voting.ballots.add' : 'voting.ballots.edit')}
      submitLabel={t('voting.ballots.save')}
      onSubmit={save}
      onClose={onClose}
    >
      <LongTextField
        id="ballot-question"
        label={t('voting.ballots.question')}
        value={text}
        onChange={setText}
        required
      />
      <SelectField
        id="ballot-majority"
        label={t('voting.ballots.majority')}
        {...(majority && { hint: describeMajority(majority, t) })}
        value={majorityType}
        options={majorities}
        onChange={setMajorityType}
      />

      <OptionsField
        initialOptions={isNew ? initial.options : null}
        options={options}
        isApproval={isApproval}
        onChange={(next, approval) => {
          setOptions(next);
          setIsApproval(approval);
        }}
      />
    </FormDialog>
  );
}

/** What can be chosen, and whether it is a yes or a no to one text. */
function OptionsField({
  initialOptions,
  options,
  isApproval,
  onChange,
}: {
  /** Only a new ballot can start from an example. */
  initialOptions: string[] | null;
  options: OptionDraft[];
  isApproval: boolean;
  onChange: (options: OptionDraft[], isApproval: boolean) => void;
}) {
  const { t } = useTranslation();
  const noneOfTheAbove = t('voting.ballots.noneOfTheAbove');

  const addOption = () => {
    const option = { key: Math.max(...options.map((item) => item.key)) + 1, label: '' };
    // "None of the above" stays the last choice when another candidate is added.
    const position = options.at(-1)?.label === noneOfTheAbove ? options.length - 1 : options.length;
    onChange(options.toSpliced(position, 0, option), false);
  };

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t('voting.ballots.options')}</legend>
      {initialOptions && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t('voting.ballots.startFrom')}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange(toDrafts(initialOptions), true)}
          >
            {t('voting.ballots.templateMotion')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange(toDrafts(['', '', noneOfTheAbove]), false)}
          >
            {t('voting.ballots.templateElection')}
          </Button>
        </div>
      )}
      {options.map((option, index) => (
        <div key={option.key} className="flex gap-2">
          <Input
            aria-label={t('voting.ballots.optionLabel', { number: index + 1 })}
            value={option.label}
            required
            maxLength={300}
            onChange={(event) =>
              // Somebody who types two candidates here must not read "Adopted" later.
              onChange(
                options.map((item) =>
                  item.key === option.key ? { ...item, label: event.target.value } : item,
                ),
                false,
              )
            }
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('voting.ballots.removeOption', { number: index + 1 })}
            disabled={options.length <= MIN_BALLOT_OPTIONS}
            onClick={() =>
              onChange(
                options.filter((item) => item.key !== option.key),
                isApproval,
              )
            }
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={addOption}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('voting.ballots.addOption')}
      </Button>
      <p className="text-xs text-muted-foreground">{t('voting.ballots.abstainHint')}</p>
      {options.length === 2 && (
        <div className="flex items-center gap-3 pt-2">
          <Switch
            id="ballot-approval"
            checked={isApproval}
            onCheckedChange={(checked) => onChange(options, checked)}
          />
          <Label htmlFor="ballot-approval">{t('voting.ballots.isApproval')}</Label>
        </div>
      )}
    </fieldset>
  );
}
