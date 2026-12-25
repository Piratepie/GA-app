import { type ApplicationDto, formatUserOrigin, type OpportunityDto } from '@ga-app/shared';
import { ChevronDown } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EntryList } from '@/components/ui/entry-list';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { ApplicationContent } from './ApplicationContent';
import { useReviewApplication } from './api';
import { ApplicationStatusBadge } from './components';
import { MakeTopicDialog } from './MakeTopicDialog';

type Decision = 'approve' | 'reject';

export function ReviewList({
  opportunity,
  applications,
  linkedId,
}: {
  opportunity: OpportunityDto;
  applications: ApplicationDto[];
  /** The application a link points at. */
  linkedId: string | null;
}) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="applications" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="applications" className="scroll-mt-24 text-xl font-bold">
          {t('opportunities.applicationCount', { count: applications.length })}
        </h2>
        {applications.length > 0 && (
          <a
            href={apiUrl(`/opportunities/${opportunity.id}/applications/export`)}
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
          >
            {t('topics.admin.export')}
          </a>
        )}
      </div>
      {applications.length === 0 && (
        <p className="text-base text-muted-foreground">{t('opportunities.noApplications')}</p>
      )}
      <EntryList>
        {applications.map((application) => (
          <ReviewRow
            key={application.id}
            opportunity={opportunity}
            application={application}
            isLinked={application.id === linkedId}
          />
        ))}
      </EntryList>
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
  const [isOpen, setIsOpen] = useState(isLinked);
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
      className={cn('scroll-mt-24', isLinked && 'ring-2 ring-primary ring-inset')}
    >
      <div className="relative flex flex-wrap items-center gap-3 p-4 transition-colors focus-within:bg-surface hover:bg-surface">
        <Avatar name={applicant.name} />
        <div className="min-w-0 flex-1">
          <h3 className="font-sans text-lg leading-snug font-semibold break-words">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`application-${id}-details`}
              className="cursor-pointer text-left after:absolute after:inset-0"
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
  const canMakeTopic = managesTopics && !promotedTopicId && status !== 'REJECTED';

  return (
    <div className="space-y-4 px-4 pt-4 pb-5">
      <ApplicationContent application={application} />
      {application.reviewMessage && (
        <p className="text-base whitespace-pre-wrap text-muted-foreground">
          {t('opportunities.reviewed', { message: application.reviewMessage })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {canMakeTopic && (
          <Button onClick={() => setMakingTopic(true)}>{t('opportunities.makeTopic')}</Button>
        )}
        {!promotedTopicId && status !== 'APPROVED' && (
          <Button
            variant={canMakeTopic ? 'outline' : 'default'}
            onClick={() => setDecision('approve')}
          >
            {t('opportunities.approve')}
          </Button>
        )}
        {!promotedTopicId && status !== 'REJECTED' && (
          <Button variant="outline" onClick={() => setDecision('reject')}>
            {t('opportunities.reject')}
          </Button>
        )}
        {managesTopics && promotedTopicId && (
          <Link
            to={`/topics/${promotedTopicId}`}
            className={buttonVariants({ variant: 'outline' })}
          >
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
        <MakeTopicDialog
          opportunity={opportunity}
          application={application}
          onClose={() => setMakingTopic(false)}
        />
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
  const errorMessage = useErrorMessage();
  const review = useReviewApplication(application.opportunityId, application.id);
  const [reviewMessage, setReviewMessage] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    review.mutate({ decision, reviewMessage }, { onSuccess: onClose });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>
          {t(`opportunities.${decision}Title`, { name: application.applicant.name })}
        </DialogTitle>
        <DialogDescription>{t('opportunities.decisionText')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <Field id="review-message" label={t('opportunities.reviewMessage')}>
            <Textarea
              id="review-message"
              value={reviewMessage}
              onChange={(event) => setReviewMessage(event.target.value)}
              required={decision === 'reject'}
              maxLength={5_000}
            />
          </Field>
          {review.error && <Alert variant="error">{errorMessage(review.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant={decision === 'reject' ? 'destructive' : 'default'}
              disabled={review.isPending}
            >
              {t(`opportunities.${decision}`)}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
