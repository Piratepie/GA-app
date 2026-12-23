import { type ProposalDto, ProposalOutcomeSchema, type VotingSessionType } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useAddToAgenda, useCreateVote, useDecideProposal } from './api';

/** From published to decided: on the agenda, to a vote, and what came out of it. */
export function DecisionPanel({ proposal }: { proposal: ProposalDto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const { notify } = useToast();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const decide = useDecideProposal(proposal.id);
  const addToAgenda = useAddToAgenda(proposal);
  const createVote = useCreateVote(proposal, [
    t('proposals.vote.for'),
    t('proposals.vote.against'),
  ]);
  const [creating, setCreating] = useState(false);
  const [type, setType] = useState<VotingSessionType>('FORM_PUBLIC');
  const error = decide.error ?? addToAgenda.error;

  return (
    <Card className="space-y-4 border-2 border-primary p-5">
      <h2 className="text-lg font-semibold">{t('proposals.decision.title')}</h2>
      <div className="flex flex-wrap gap-2">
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
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('proposals.decision.openVote')}
          </Link>
        ) : (
          !config.hideVoting &&
          can('voting.create') &&
          can('voting.setup') && (
            <Button variant="outline" onClick={() => setCreating(true)}>
              {t('proposals.decision.createVote')}
            </Button>
          )
        )}
      </div>
      <div className="max-w-xs">
        <Field id="proposal-outcome" label={t('proposals.decision.outcome')}>
          <Select
            id="proposal-outcome"
            value={proposal.outcome ?? ''}
            disabled={decide.isPending}
            onChange={(event) =>
              decide.mutate({
                outcome: ProposalOutcomeSchema.safeParse(event.target.value).data ?? null,
              })
            }
          >
            <option value="">{t('proposals.decision.open')}</option>
            {ProposalOutcomeSchema.options.map((outcome) => (
              <option key={outcome} value={outcome}>
                {t(`proposals.outcomes.${outcome}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      <ConfirmDialog
        open={creating}
        title={t('proposals.decision.createVote')}
        description={t('proposals.decision.createVoteText', {
          majority: t(`voting.majority.${proposal.majority}`),
        })}
        confirmLabel={t('common.create')}
        onConfirm={async () => {
          const session = await createVote.mutateAsync(type);
          navigate(`/voting/${session.id}/manage`);
        }}
        onClose={() => setCreating(false)}
      >
        <div className="mt-4">
          <Field id="proposal-vote-type" label={t('voting.form.type')}>
            <Select
              id="proposal-vote-type"
              value={type}
              onChange={(event) =>
                setType(event.target.value === 'FORM_SECRET' ? 'FORM_SECRET' : 'FORM_PUBLIC')
              }
            >
              {(['FORM_PUBLIC', 'FORM_SECRET'] as const).map((option) => (
                <option key={option} value={option}>
                  {t(`voting.types.${option}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </ConfirmDialog>
    </Card>
  );
}
