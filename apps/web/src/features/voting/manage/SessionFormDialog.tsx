import {
  type CreateVotingSessionPayload,
  DEFAULT_VOTING_RULES,
  type QuorumRule,
  QuorumRuleSchema,
  SESSION_PERMISSIONS,
  type VotingRules,
  type VotingSessionDto,
  type VotingSessionType,
  VotingSessionTypeSchema,
} from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PublishField } from '@/components/publish/PublishField';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { parseUserIds } from '@/lib/parseUserIds';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { useVotingRoles } from '../api';
import { type Helper, HelpersField } from './HelpersField';

const RULE_KEYS = ['excludeAbstentions', 'simpleStrict', 'twoThirdsInclusive'] as const;

/** Creates a session, or edits one (the type and weighting are then fixed). */
export function SessionFormDialog({
  session,
  onSave,
  onClose,
}: {
  session?: VotingSessionDto;
  onSave: (input: CreateVotingSessionPayload) => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const [name, setName] = useState(session?.name ?? '');
  const [description, setDescription] = useState(session?.description ?? '');
  const [type, setType] = useState<VotingSessionType>(session?.type ?? 'FORM_SECRET');
  const [isWeighted, setIsWeighted] = useState(session?.isWeighted ?? false);
  const [eventId, setEventId] = useState(session?.eventId ?? '');
  const [scrutineers, setScrutineers] = useState(session?.scrutineers.join(', ') ?? '');
  const [helpers, setHelpers] = useState<Helper[]>(
    () => session?.helpers.map((helper, key) => ({ ...helper, key })) ?? [],
  );
  const roles = useVotingRoles();
  // The server only lets people with every permission in the vote change who works on it.
  const canChangeTeam = !session || session.myPermissions.length === SESSION_PERMISSIONS.length;
  const [rules, setRules] = useState<VotingRules | null>(session?.majorityRulesOverride ?? null);
  const [quorumRule, setQuorumRule] = useState<QuorumRule>(session?.quorumRule ?? 'HALF_OF_VOTES');
  const [loadedPublication] = useState(session?.publishedSince ?? null);
  const [publishedSince, setPublishedSince] = useState(loadedPublication);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name,
        description,
        type,
        isWeighted,
        eventId: eventId || null,
        ...(canChangeTeam
          ? {
              scrutineers: parseUserIds(scrutineers),
              helpers: helpers
                .filter((helper) => helper.userId.trim() !== '')
                .map(({ userId, roleId }) => ({ userId, roleId })),
            }
          : {}),
        majorityRulesOverride: rules,
        quorumRule,
        // Left out when unchanged: a colleague may have published it in the meantime
        ...(publishedSince === loadedPublication ? {} : { publishedSince }),
      });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t(session ? 'voting.form.editTitle' : 'voting.newSession')}</DialogTitle>
        <form className="mt-4 space-y-4" onSubmit={(event) => void save(event)}>
          <Field id="session-name" label={t('voting.form.name')}>
            <Input
              id="session-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={200}
            />
          </Field>
          <Field id="session-description" label={t('voting.form.description')}>
            <Textarea
              id="session-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <Field
            id="session-type"
            label={t('voting.form.type')}
            hint={t(`voting.typeHints.${type}`)}
          >
            <Select
              id="session-type"
              value={type}
              disabled={session !== undefined}
              onChange={(event) => setType(VotingSessionTypeSchema.parse(event.target.value))}
            >
              {VotingSessionTypeSchema.options.map((option) => (
                <option key={option} value={option}>
                  {t(`voting.types.${option}`)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex items-center gap-3">
            <Switch
              id="session-weighted"
              checked={isWeighted}
              onCheckedChange={setIsWeighted}
              disabled={session !== undefined}
            />
            <Label htmlFor="session-weighted">{t('voting.form.weighted')}</Label>
          </div>
          <Field id="session-event" label={t('voting.form.event')}>
            <Select
              id="session-event"
              value={eventId}
              onChange={(event) => setEventId(event.target.value)}
            >
              <option value="">{t('voting.form.noEvent')}</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="session-scrutineers"
            label={t('voting.form.scrutineers')}
            hint={t('voting.form.scrutineersHint')}
          >
            <Input
              id="session-scrutineers"
              value={scrutineers}
              onChange={(event) => setScrutineers(event.target.value)}
              disabled={!canChangeTeam}
              autoCapitalize="none"
              spellCheck={false}
            />
          </Field>
          {canChangeTeam && roles.length > 0 && (
            <HelpersField roles={roles} helpers={helpers} onChange={setHelpers} />
          )}

          <Field
            id="session-quorum"
            label={t('voting.form.quorum')}
            hint={t('voting.form.quorumHint')}
          >
            <Select
              id="session-quorum"
              value={quorumRule}
              onChange={(event) => setQuorumRule(QuorumRuleSchema.parse(event.target.value))}
            >
              {QuorumRuleSchema.options.map((rule) => (
                <option key={rule} value={rule}>
                  {t(`voting.quorum.rules.${rule}`)}
                </option>
              ))}
            </Select>
          </Field>

          <fieldset className="space-y-3 rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-medium">{t('voting.form.rules')}</legend>
            <div className="flex items-center gap-3">
              <Switch
                id="session-rules"
                checked={rules !== null}
                onCheckedChange={(custom) => setRules(custom ? DEFAULT_VOTING_RULES : null)}
              />
              <Label htmlFor="session-rules">{t('voting.form.customRules')}</Label>
            </div>
            {rules &&
              RULE_KEYS.map((key) => (
                <div key={key} className="flex items-center gap-3">
                  <Switch
                    id={`session-rule-${key}`}
                    checked={rules[key]}
                    onCheckedChange={(checked) => setRules({ ...rules, [key]: checked })}
                  />
                  <Label htmlFor={`session-rule-${key}`}>
                    {t(`configurations.assembly.${key}`)}
                  </Label>
                </div>
              ))}
          </fieldset>

          <PublishField
            id="session-publish"
            value={publishedSince}
            isPublished={!['DRAFT', 'SCHEDULED'].includes(session?.status ?? 'DRAFT')}
            onChange={setPublishedSince}
          />

          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={saving}>
              {session ? t('common.save') : t('common.create')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
