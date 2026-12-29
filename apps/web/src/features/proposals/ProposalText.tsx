import type { ProposalDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/layout/Section';
import { NotLoaded } from '@/components/ui/not-loaded';
import { titleOf } from './domain/proposal';
import { useProposal } from './queries';
import { TextComparison } from './TextComparison';

/** What a proposal changes, and why. */
export function ProposalText({ proposal }: { proposal: ProposalDto }) {
  const { t } = useTranslation();
  return (
    <>
      <TextComparison
        current={proposal.currentText}
        proposed={proposal.proposedText}
        isAmendment={proposal.parentId !== null}
      />
      <Section title={t('proposals.rationale')}>
        <p className="max-w-[70ch] text-base leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {proposal.rationale}
        </p>
      </Section>
    </>
  );
}

/** The same inside a page about something else. */
export function ProposalPanel({ proposalId }: { proposalId: string }) {
  const { data: proposal, error } = useProposal(proposalId);
  if (!proposal) return <NotLoaded error={error} className="h-40" />;
  return (
    <section aria-label={titleOf(proposal)} className="space-y-5">
      <h2 className="text-xl font-semibold wrap-anywhere">{titleOf(proposal)}</h2>
      <ProposalText proposal={proposal} />
    </section>
  );
}
