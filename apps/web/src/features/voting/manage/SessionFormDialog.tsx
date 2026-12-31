import {
  type CreateVotingSessionPayload,
  QuorumRule,
  QuorumRuleSchema,
  type VotingSessionDto,
  VotingSessionType,
  VotingSessionTypeSchema,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PublishField } from '@/components/publish/PublishField';
import {
  LongTextField,
  SelectField,
  SwitchField,
  TextField,
  toOptions,
} from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { FormTabs } from '@/components/ui/form-tabs';
import { useDraft } from '@/lib/useDraft';
import { useEventOptions } from '@/lib/useEventOptions';
import { isPublished } from '../domain/session';

/** A new vote is one of the assembly, where the National Organisations have their own weights. */
function formOf(session: VotingSessionDto | undefined, currentEventId: string) {
  return {
    name: session?.name ?? '',
    description: session?.description ?? '',
    type: session?.type ?? VotingSessionType.FORM_SECRET,
    isWeighted: session?.isWeighted ?? true,
    eventId: session ? (session.eventId ?? '') : currentEventId,
    quorumRule: session?.quorumRule ?? QuorumRule.HALF_OF_VOTES,
    publishedSince: session?.publishedSince ?? null,
  };
}
type SessionValues = ReturnType<typeof formOf>;

interface FieldsProps {
  form: SessionValues;
  change: (patch: Partial<SessionValues>) => void;
  /** Undefined for a new vote. */
  session: VotingSessionDto | undefined;
}

/** Creates a session, or edits one (the type and weighting are then fixed). */
export function SessionFormDialog({
  session,
  currentEventId = '',
  onSave,
  onClose,
}: {
  session?: VotingSessionDto;
  /** Chosen for a new vote. */
  currentEventId?: string;
  onSave: (input: CreateVotingSessionPayload) => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [form, change] = useDraft(() => formOf(session, currentEventId));
  const [loadedPublication] = useState(form.publishedSince);

  const save = () => {
    const { eventId, publishedSince, ...fields } = form;
    return onSave({
      ...fields,
      eventId: eventId || null,
      // Left out when unchanged: a colleague may have published it in the meantime
      ...(publishedSince === loadedPublication ? {} : { publishedSince }),
    });
  };

  return (
    <FormDialog
      title={t(session ? 'voting.form.editTitle' : 'voting.newSession')}
      submitLabel={t(session ? 'common.save' : 'common.create')}
      onSubmit={save}
      onClose={onClose}
    >
      <FormTabs
        sections={[
          {
            id: 'setup',
            label: t('voting.form.setupTab'),
            content: <SetupFields form={form} change={change} session={session} />,
          },
          {
            id: 'advanced',
            label: t('voting.form.advancedTab'),
            content: <AdvancedFields form={form} change={change} session={session} />,
          },
        ]}
      />
    </FormDialog>
  );
}

function SetupFields({ form, change, session }: FieldsProps) {
  const { t } = useTranslation();
  const events = useEventOptions();
  return (
    <>
      <TextField
        id="session-name"
        label={t('voting.form.name')}
        value={form.name}
        onChange={(name) => change({ name })}
        required
        maxLength={200}
      />
      <SelectField
        id="session-type"
        label={t('voting.form.type')}
        hint={t(`voting.typeHints.${form.type}`)}
        value={form.type}
        disabled={session !== undefined}
        options={toOptions(VotingSessionTypeSchema.options, (option) =>
          t(`voting.types.${option}`),
        )}
        onChange={(type) => change({ type })}
      />
      <SelectField
        id="session-event"
        label={t('voting.form.event')}
        value={form.eventId}
        hint={
          session && !session.eventId && session.tickets.length > 0 && form.eventId
            ? t('voting.form.eventVoters')
            : undefined
        }
        options={[{ id: '', name: t('voting.form.noEvent') }, ...events]}
        onChange={(eventId) => change({ eventId })}
      />
      <SwitchField
        id="session-weighted"
        label={t('voting.form.weighted')}
        hint={t('voting.form.weightedHint')}
        checked={form.isWeighted}
        onCheckedChange={(isWeighted) => change({ isWeighted })}
        disabled={session !== undefined}
      />
    </>
  );
}

function AdvancedFields({ form, change, session }: FieldsProps) {
  const { t } = useTranslation();
  return (
    <>
      <LongTextField
        id="session-description"
        label={t('voting.form.description')}
        value={form.description}
        onChange={(description) => change({ description })}
      />
      <SelectField
        id="session-quorum"
        label={t('voting.form.quorum')}
        hint={t('voting.form.quorumHint')}
        value={form.quorumRule}
        options={toOptions(QuorumRuleSchema.options, (rule) => t(`voting.quorum.rules.${rule}`))}
        onChange={(quorumRule) => change({ quorumRule })}
      />
      <PublishField
        id="session-publish"
        value={form.publishedSince}
        isPublished={session !== undefined && isPublished(session)}
        onChange={(publishedSince) => change({ publishedSince })}
      />
    </>
  );
}
