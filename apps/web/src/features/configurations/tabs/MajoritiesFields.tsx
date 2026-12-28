import { CountedOverSchema, MAX_MAJORITIES, type Majority } from '@ga-app/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FractionInput } from '@/components/ui/fraction-input';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { describeMajority } from '@/lib/describeMajority';
import { createRandomId } from '@/lib/randomId';
import { SettingGroup } from '../SettingRows';

const HALF = { numerator: 1, denominator: 2 };

type Comparison = 'mostVotes' | 'moreThan' | 'atLeast';

function comparisonOf({ needed, isInclusive }: Majority): Comparison {
  if (!needed) return 'mostVotes';
  return isInclusive ? 'atLeast' : 'moreThan';
}

/** The majorities of the organisation. Each one opens to change it. */
export function MajoritiesFields({
  majorities,
  usedIds,
  onChange,
}: {
  majorities: Majority[];
  /** A majority that one of the assembly rules needs cannot be removed. */
  usedIds: readonly string[];
  onChange: (majorities: Majority[]) => void;
}) {
  const { t } = useTranslation();
  const [addedId, setAddedId] = useState<string | null>(null);

  const add = () => {
    const id = createRandomId();
    setAddedId(id);
    onChange([
      ...majorities,
      { id, name: '', needed: HALF, isInclusive: false, countedOver: 'VOTES_FOR_OPTIONS' },
    ]);
  };

  return (
    <SettingGroup
      title={t('configurations.majorities.title')}
      text={t('configurations.majorities.text')}
    >
      {majorities.map((majority) => (
        <details
          key={majority.id}
          open={majority.id === addedId}
          className="px-4 py-2"
          // The browser cannot point at a wrong field that is folded away.
          onInvalidCapture={(event) => {
            event.currentTarget.open = true;
          }}
        >
          <summary className="flex min-h-11 cursor-pointer items-center gap-3 py-1">
            <span className="min-w-0">
              <span className="block font-semibold break-words">
                {majority.name || t('configurations.majorities.new')}
              </span>
              <span className="block text-sm text-muted-foreground">
                {describeMajority(majority, t)}
              </span>
            </span>
          </summary>
          <MajorityFields
            majority={majority}
            isUsed={usedIds.includes(majority.id)}
            onChange={(changed) =>
              onChange(majorities.map((item) => (item.id === changed.id ? changed : item)))
            }
            onRemove={() => onChange(majorities.filter(({ id }) => id !== majority.id))}
          />
        </details>
      ))}
      <div className="px-4 py-3">
        <Button variant="outline" disabled={majorities.length >= MAX_MAJORITIES} onClick={add}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('configurations.majorities.add')}
        </Button>
      </div>
    </SettingGroup>
  );
}

function MajorityFields({
  majority,
  isUsed,
  onChange,
  onRemove,
}: {
  majority: Majority;
  isUsed: boolean;
  onChange: (majority: Majority) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { id, needed } = majority;

  return (
    <div className="space-y-4 py-3">
      <Field id={`${id}-name`} label={t('configurations.majorities.name')}>
        <Input
          id={`${id}-name`}
          value={majority.name}
          required
          maxLength={80}
          onChange={(event) => onChange({ ...majority, name: event.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-needed`} label={t('configurations.majorities.needed')}>
          <Select
            id={`${id}-needed`}
            value={comparisonOf(majority)}
            onChange={(event) =>
              onChange({
                ...majority,
                isInclusive: event.target.value === 'atLeast',
                ...(event.target.value === 'mostVotes'
                  ? { needed: null, countedOver: 'VOTES_FOR_OPTIONS' }
                  : { needed: needed ?? HALF }),
              })
            }
          >
            {(['mostVotes', 'moreThan', 'atLeast'] satisfies Comparison[]).map((option) => (
              <option key={option} value={option}>
                {t(`configurations.majorities.comparisons.${option}`)}
              </option>
            ))}
          </Select>
        </Field>
        {needed && (
          <Field id={`${id}-part`} label={t('configurations.majorities.part')}>
            <FractionInput
              id={`${id}-part`}
              value={needed}
              min={1}
              // Nothing can be more than all votes.
              max={majority.isInclusive ? needed.denominator : needed.denominator - 1}
              onChange={(part) => onChange({ ...majority, needed: part })}
            />
          </Field>
        )}
      </div>
      {needed && (
        <Field id={`${id}-over`} label={t('configurations.majorities.countedOver')}>
          <Select
            id={`${id}-over`}
            value={majority.countedOver}
            onChange={(event) =>
              onChange({ ...majority, countedOver: CountedOverSchema.parse(event.target.value) })
            }
          >
            {CountedOverSchema.options.map((option) => (
              <option key={option} value={option}>
                {t(`configurations.majorities.over.${option}`)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={isUsed} onClick={onRemove}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t('common.delete')}
        </Button>
        {isUsed && (
          <p className="text-sm text-muted-foreground">{t('configurations.majorities.inUse')}</p>
        )}
      </div>
    </div>
  );
}
