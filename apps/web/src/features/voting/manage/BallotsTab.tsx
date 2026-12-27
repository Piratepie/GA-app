import {
  type BallotInput,
  type MajorityType,
  MajorityTypeSchema,
  MIN_BALLOT_OPTIONS,
  type VotingBallotDto,
  type VotingSessionDto,
} from '@ga-app/shared';
import { ArrowDown, ArrowUp, CircleHelp, Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useReplaceBallots } from '../api';
import { sessionRights } from '../permissions';

function toInput(ballot: VotingBallotDto): BallotInput {
  return {
    text: ballot.text,
    majorityType: ballot.majorityType,
    isApproval: ballot.isApproval,
    options: ballot.options.map((option) => option.label),
  };
}

function swap<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  if (item !== undefined) copy.splice(to, 0, item);
  return copy;
}

export function BallotsTab({ session }: { session: VotingSessionDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const replaceBallots = useReplaceBallots(session.id);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const isLocked = session.startsAt !== null || session.resultsPublished;
  const canEdit = !isLocked && sessionRights(session).canSetUp;
  const ballots = session.ballots.map(toInput);

  const saveAll = async (next: BallotInput[]) => {
    await replaceBallots.mutateAsync(next);
    notify(t('voting.ballots.saved'), 'success');
  };
  const change = (next: BallotInput[]) =>
    saveAll(next).catch((err: unknown) => notify(errorMessage(err), 'error'));
  const saveEdited = async (index: number, ballot: BallotInput) => {
    const next = [...ballots];
    next[index] = ballot;
    await saveAll(next);
    setEditingIndex(null);
  };

  return (
    <div className="space-y-4">
      {isLocked && <Alert variant="info">{t('voting.manage.locked')}</Alert>}
      {ballots.length === 0 && editingIndex === null && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {t('voting.ballots.empty')}
        </p>
      )}

      {session.ballots.map((ballot, index) =>
        editingIndex === index ? (
          <BallotEditor
            key={ballot.id}
            initial={toInput(ballot)}
            onSave={(input) => saveEdited(index, input)}
            onCancel={() => setEditingIndex(null)}
          />
        ) : (
          <Card key={ballot.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:justify-between">
            <div className="min-w-0">
              <h2 className="font-semibold break-words whitespace-pre-wrap text-foreground">
                {ballot.text}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(`voting.majority.${ballot.majorityType}`)}
              </p>
              <ol className="mt-2 list-decimal pl-5 text-sm text-foreground">
                {ballot.options.map((option) => (
                  <li key={option.id}>{option.label}</li>
                ))}
              </ol>
            </div>
            {canEdit && editingIndex === null && (
              <div className="flex shrink-0 gap-1 self-start">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('voting.ballots.moveUp', { ballot: ballot.text })}
                  disabled={index === 0 || replaceBallots.isPending}
                  onClick={() => void change(swap(ballots, index, index - 1))}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('voting.ballots.moveDown', { ballot: ballot.text })}
                  disabled={index === ballots.length - 1 || replaceBallots.isPending}
                  onClick={() => void change(swap(ballots, index, index + 1))}
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${t('common.edit')}: ${ballot.text}`}
                  onClick={() => setEditingIndex(index)}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${t('common.delete')}: ${ballot.text}`}
                  disabled={replaceBallots.isPending}
                  onClick={() => void change(ballots.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </Card>
        ),
      )}

      {editingIndex === ballots.length && (
        <BallotEditor
          isNew
          initial={{
            text: '',
            majorityType: 'SIMPLE',
            isApproval: true,
            options: [t('voting.ballots.approve'), t('voting.ballots.reject')],
          }}
          onSave={(input) => saveEdited(ballots.length, input)}
          onCancel={() => setEditingIndex(null)}
        />
      )}
      {canEdit && editingIndex === null && (
        <Button onClick={() => setEditingIndex(ballots.length)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('voting.ballots.add')}
        </Button>
      )}
    </div>
  );
}

interface OptionDraft {
  key: number;
  label: string;
}

const toDrafts = (labels: readonly string[]): OptionDraft[] =>
  labels.map((label, key) => ({ key, label }));

function BallotEditor({
  isNew = false,
  initial,
  onSave,
  onCancel,
}: {
  isNew?: boolean;
  initial: BallotInput;
  onSave: (ballot: BallotInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [text, setText] = useState(initial.text);
  const [majorityType, setMajorityType] = useState<MajorityType>(initial.majorityType);
  const [options, setOptions] = useState(() => toDrafts(initial.options));
  const [isApproval, setIsApproval] = useState(initial.isApproval);
  const noneOfTheAbove = t('voting.ballots.noneOfTheAbove');
  const [showHelp, setShowHelp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addOption = () => {
    const option = { key: Math.max(...options.map((item) => item.key)) + 1, label: '' };
    // "None of the above" stays the last choice when another candidate is added.
    const position = options.at(-1)?.label === noneOfTheAbove ? options.length - 1 : options.length;
    setOptions(options.toSpliced(position, 0, option));
    setIsApproval(false);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({
        text,
        majorityType,
        isApproval,
        options: options.map((option) => option.label),
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Card className="p-5">
      <form className="space-y-4" onSubmit={(event) => void save(event)}>
        <Field id="ballot-question" label={t('voting.ballots.question')}>
          <Textarea
            id="ballot-question"
            value={text}
            onChange={(event) => setText(event.target.value)}
            required
          />
        </Field>
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field id="ballot-majority" label={t('voting.ballots.majority')}>
              <Select
                id="ballot-majority"
                value={majorityType}
                onChange={(event) => setMajorityType(MajorityTypeSchema.parse(event.target.value))}
              >
                {MajorityTypeSchema.options.map((option) => (
                  <option key={option} value={option}>
                    {t(`voting.majority.${option}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('voting.ballots.explain')}
            aria-expanded={showHelp}
            onClick={() => setShowHelp((open) => !open)}
          >
            <CircleHelp className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
        {showHelp && (
          <Alert variant="info">
            <ul className="space-y-1">
              <li>{t('voting.ballots.helpRelative')}</li>
              <li>{t('voting.ballots.helpSimple')}</li>
              <li>{t('voting.ballots.helpTwoThirds')}</li>
            </ul>
          </Alert>
        )}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t('voting.ballots.options')}</legend>
          {isNew && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">{t('voting.ballots.startFrom')}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setOptions(toDrafts(initial.options));
                  setIsApproval(true);
                }}
              >
                {t('voting.ballots.templateMotion')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setOptions(toDrafts(['', '', noneOfTheAbove]));
                  setIsApproval(false);
                }}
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
                onChange={(event) => {
                  setOptions((prev) =>
                    prev.map((item) =>
                      item.key === option.key ? { ...item, label: event.target.value } : item,
                    ),
                  );
                  // Somebody who types the names of two candidates here must not read "Adopted" later.
                  setIsApproval(false);
                }}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('voting.ballots.removeOption', { number: index + 1 })}
                disabled={options.length <= MIN_BALLOT_OPTIONS}
                onClick={() => setOptions((prev) => prev.filter((item) => item.key !== option.key))}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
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
              <Switch id="ballot-approval" checked={isApproval} onCheckedChange={setIsApproval} />
              <Label htmlFor="ballot-approval">{t('voting.ballots.isApproval')}</Label>
            </div>
          )}
        </fieldset>

        {error && <Alert variant="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={saving}>
            {t('voting.ballots.save')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
