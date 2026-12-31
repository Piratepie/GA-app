import {
  type ApplicationDto,
  ApplicationStatus,
  formatUserOrigin,
  type OpportunityDto,
} from '@ga-app/shared';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { LongTextField } from '@/components/ui/fields';
import { FormDialog } from '@/components/ui/form-dialog';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useLinkedElement } from '@/lib/useLinkedElement';
import { ApplicationContent } from './ApplicationContent';
import { ApplicationStatusBadge } from './components';
import { MakeTopicDialog } from './MakeTopicDialog';
import { ApplicantDetails } from './MyApplication';
import { useReviewApplication } from './queries';

type Decision = 'approve' | 'reject';

export function ReviewList({
  opportunity,
  applications,
}: {
  opportunity: OpportunityDto;
  applications: ApplicationDto[];
}) {
  const { t } = useTranslation();
  const linkedId = useLinkedElement('application', true);
  return (
    <section aria-labelledby="applications" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="applications" className="scroll-mt-24 text-lg font-semibold">
          {t('opportunities.applicationCount', { count: applications.length })}
        </h2>
        {applications.length > 0 && (
          <a
            href={apiUrl(`/opportunities/${opportunity.id}/applications/export`)}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('topics.admin.export')}
          </a>
        )}
      </div>
      <ul>
        {applications.map((application) => (
          <ReviewRow
            key={application.id}
            opportunity={opportunity}
            application={application}
            isLinked={application.id === linkedId}
          />
        ))}
      </ul>
    </section>
  );
}

/** One line for each application, which opens to show the rest. */
function ReviewRow({
  opportunity,
  application,
  isLinked,
}: {
  opportunity: OpportunityDto;
  application: ApplicationDto;
  isLinked: boolean;
}) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const [isOpen, setIsOpen] = useState(isLinked || application.isOwn);
  const { applicant, id, attachments } = application;
  const facts = [
    formatUserOrigin(applicant, config.usersOriginDisplay),
    formatDateTime(application.createdAt, config.timezone),
    attachments.length > 0 && t('opportunities.documentCount', { count: attachments.length }),
  ];

  return (
    <li
      id={`application-${id}`}
      tabIndex={-1}
      className={cn('scroll-mt-24', isLinked && 'rounded-control ring-2 ring-primary ring-inset')}
    >
      <div
        className={cn(
          'relative flex flex-wrap items-center gap-3 px-3 py-2 transition-colors focus-within:bg-surface hover:bg-surface sm:px-4',
          isOpen && 'bg-accent-surface',
        )}
      >
        <Avatar name={applicant.name} />
        <div className="min-w-0 flex-1">
          <h3 className="text-base leading-snug font-bold wrap-anywhere">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`application-${id}-details`}
              className="cursor-pointer text-left underline-offset-4 after:absolute after:inset-0 focus-visible:underline"
              onClick={() => setIsOpen(!isOpen)}
            >
              {applicant.name}
            </button>
          </h3>
          <p className="text-sm break-words text-muted-foreground">
            {facts.filter(Boolean).join(' · ')}
          </p>
        </div>
        <ChevronDown
          className={cn(
            'h-5 w-5 shrink-0 transition-transform sm:order-last',
            isOpen && 'rotate-180',
          )}
          aria-hidden="true"
        />
        {/* On a phone on a line of its own, so that the name has room */}
        <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
          <ApplicationStatusBadge status={application.status} />
          {/* Above the button that covers the whole row */}
          <div className="relative">
            <CopyLinkButton
              path={`/opportunities/${opportunity.id}?application=${id}`}
              to={applicant.name}
            />
          </div>
        </div>
      </div>
      <div id={`application-${id}-details`} hidden={!isOpen}>
        {isOpen && <ReviewDetails opportunity={opportunity} application={application} />}
      </div>
    </li>
  );
}

function ReviewDetails({
  opportunity,
  application,
}: {
  opportunity: OpportunityDto;
  application: ApplicationDto;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [makingTopic, setMakingTopic] = useState(false);
  const { status, promotedTopicId } = application;
  const managesTopics = can('topics.manage') && !config.hideQATopics;
  const canMakeTopic = managesTopics && !promotedTopicId && status !== ApplicationStatus.REJECTED;

  return (
    <div className="space-y-4 px-3 py-5 sm:px-4">
      {application.isOwn ? (
        <ApplicantDetails opportunity={opportunity} application={application} />
      ) : (
        <>
          <ApplicationContent application={application} />
          {application.reviewMessage && (
            <p className="text-base whitespace-pre-wrap text-muted-foreground">
              {t('opportunities.reviewed', { message: application.reviewMessage })}
            </p>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {canMakeTopic && (
          <Button onClick={() => setMakingTopic(true)}>{t('opportunities.makeTopic')}</Button>
        )}
        {!promotedTopicId && status !== ApplicationStatus.APPROVED && (
          <Button
            variant={canMakeTopic ? 'outline' : 'default'}
            onClick={() => setDecision('approve')}
          >
            {t('opportunities.approve')}
          </Button>
        )}
        {!promotedTopicId && status !== ApplicationStatus.REJECTED && (
          <Button variant="outline" onClick={() => setDecision('reject')}>
            {t('opportunities.reject')}
          </Button>
        )}
        {managesTopics && promotedTopicId && (
          <Link to={`/topics/${promotedTopicId}`} className={buttonVariants({ variant: 'link' })}>
            {t('opportunities.viewTopic')}
          </Link>
        )}
      </div>
      {decision && (
        <DecisionDialog
          application={application}
          decision={decision}
          onClose={() => setDecision(null)}
        />
      )}
      {makingTopic && (
        <MakeTopicDialog application={application} onClose={() => setMakingTopic(false)} />
      )}
    </div>
  );
}

function DecisionDialog({
  application,
  decision,
  onClose,
}: {
  application: ApplicationDto;
  decision: Decision;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const review = useReviewApplication(application.opportunityId, application.id);
  const [reviewMessage, setReviewMessage] = useState('');

  const submit = () => review.mutateAsync({ decision, reviewMessage });
  return (
    <FormDialog
      title={t(`opportunities.${decision}Title`, { name: application.applicant.name })}
      description={t('opportunities.decisionText')}
      submitLabel={t(`opportunities.${decision}`)}
      onSubmit={submit}
      onClose={onClose}
    >
      <LongTextField
        id="review-message"
        label={t('opportunities.reviewMessage')}
        value={reviewMessage}
        onChange={setReviewMessage}
        required={decision === 'reject'}
        maxLength={5_000}
      />
    </FormDialog>
  );
}
