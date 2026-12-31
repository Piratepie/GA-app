import { type ProposalDto, ProposalOutcomeSchema, VotingSessionType } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorAlert } from '@/components/ui/error-alert';
import { SelectField, toOptions } from '@/components/ui/fields';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useAddToAgenda, useCreateVote, useDecideProposal } from './queries';

/** A decision on a proposal is always a vote on a form. */
const FORM_TYPES = [VotingSessionType.FORM_PUBLIC, VotingSessionType.FORM_SECRET] as const;
type FormType = (typeof FORM_TYPES)[number];

/** From published to decided: on the agenda, to a vote, and what came out of it. */
export function DecisionPanel({ proposal }: { proposal: ProposalDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const { notify } = useToast();
  const navigate = useNavigate();
  const decide = useDecideProposal(proposal.id);
  const addToAgenda = useAddToAgenda(proposal);
  const createVote = useCreateVote(proposal, [
    t('proposals.vote.for'),
    t('proposals.vote.against'),
  ]);
  const [creating, setCreating] = useState(false);
  const [type, setType] = useState<FormType>(VotingSessionType.FORM_PUBLIC);
  const error = decide.error ?? addToAgenda.error;

  return (
    <section aria-labelledby="proposal-in-assembly" className="max-w-3xl space-y-4">
      <h2 id="proposal-in-assembly" className="text-lg font-semibold">
        {t('proposals.decision.title')}
      </h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-60">
          <SelectField
            id="proposal-outcome"
            label={t('proposals.decision.outcome')}
            value={proposal.outcome ?? ''}
            disabled={decide.isPending}
            onChange={(value) =>
              decide.mutate({
                outcome: ProposalOutcomeSchema.safeParse(value).data ?? null,
              })
            }
            options={[
              { id: '', name: t('proposals.decision.open') },
              ...toOptions(ProposalOutcomeSchema.options, (outcome) =>
                t(`proposals.outcomes.${outcome}`),
              ),
            ]}
          />
        </div>
        {!config.hideAgenda && can('agenda.manage') && (
          <Button
            variant="outline"
            disabled={addToAgenda.isPending}
            onClick={() =>
              addToAgenda.mutate(undefined, {
                onSuccess: () => notify(t('proposals.decision.onAgenda'), 'success'),
              })
            }
          >
            {t('proposals.decision.addToAgenda')}
          </Button>
        )}
        {proposal.votingSession ? (
          <Link
            to={`/voting/${proposal.votingSession.id}/manage`}
            className={buttonVariants({ variant: 'link' })}
          >
            {t('proposals.decision.openVote')}
          </Link>
        ) : (
          !config.hideVoting &&
          can('voting.create') &&
          can('voting.setup') && (
            <Button onClick={() => setCreating(true)}>{t('proposals.decision.createVote')}</Button>
          )
        )}
      </div>
      <ErrorAlert error={error} />
      <ConfirmDialog
        open={creating}
        title={t('proposals.decision.createVote')}
        description={t('proposals.decision.createVoteText', {
          majority: proposal.majority.name,
        })}
        confirmLabel={t('common.create')}
        onConfirm={async () => {
          const session = await createVote.mutateAsync(type);
          navigate(`/voting/${session.id}/manage`);
        }}
        onClose={() => setCreating(false)}
      >
        <div className="mt-4">
          <SelectField
            id="proposal-vote-type"
            label={t('voting.form.type')}
            value={type}
            onChange={setType}
            options={toOptions(FORM_TYPES, (option) => t(`voting.types.${option}`))}
          />
        </div>
      </ConfirmDialog>
    </section>
  );
}
