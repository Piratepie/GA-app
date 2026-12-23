import { type ApplicationDto, formatUserOrigin, type OpportunityDto } from '@ga-app/shared';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { CopyLinkButton } from '@/components/CopyLinkButton';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCategoryOptions } from '@/lib/useCategoryOptions';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { ApplicationContent } from './ApplicationContent';
import { useCreateTopicFromApplication, useReviewApplication } from './api';
import { ApplicationStatusBadge } from './components';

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
        <h2 id="applications" className="text-xl font-bold">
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
      <ul className="space-y-4">
        {applications.map((application) => (
          <li key={application.id}>
            <ReviewCard application={application} isLinked={application.id === linkedId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReviewCard({ application, isLinked }: { application: ApplicationDto; isLinked: boolean }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { config } = usePublicConfig();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [promoting, setPromoting] = useState(false);
  const { applicant, status, promotedTopicId } = application;

  return (
    <Card
      id={`application-${application.id}`}
      tabIndex={-1}
      className={cn('scroll-mt-24 space-y-4 p-5', isLinked && 'ring-2 ring-primary')}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-sm">
          <Avatar name={applicant.name} />
          <div>
            <h3 className="font-semibold">{applicant.name}</h3>
            <p className="text-xs text-muted-foreground">
              {[
                formatUserOrigin(applicant, config.usersOriginDisplay),
                formatDateTime(application.createdAt, config.timezone),
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          </div>
        </div>
        <ApplicationStatusBadge status={status} />
      </div>
      <ApplicationContent application={application} />
      {application.reviewMessage && (
        <p className="text-base whitespace-pre-wrap text-muted-foreground">
          {t('opportunities.reviewed', { message: application.reviewMessage })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!promotedTopicId && status !== 'APPROVED' && (
          <Button onClick={() => setDecision('approve')}>{t('opportunities.approve')}</Button>
        )}
        {!promotedTopicId && status !== 'REJECTED' && (
          <Button variant="outline" onClick={() => setDecision('reject')}>
            {t('opportunities.reject')}
          </Button>
        )}
        {can('topics.manage') &&
          !config.hideQATopics &&
          status === 'APPROVED' &&
          !promotedTopicId && (
            <Button variant="outline" onClick={() => setPromoting(true)}>
              {t('opportunities.makeTopic')}
            </Button>
          )}
        {promotedTopicId && can('topics.manage') && (
          <Link
            to={`/topics/${promotedTopicId}`}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('opportunities.viewTopic')}
          </Link>
        )}
        <CopyLinkButton
          path={`/opportunities/${application.opportunityId}?application=${application.id}`}
          to={applicant.name}
        />
      </div>
      {decision && (
        <DecisionDialog
          application={application}
          decision={decision}
          onClose={() => setDecision(null)}
        />
      )}
      {promoting && <PromoteDialog application={application} onClose={() => setPromoting(false)} />}
    </Card>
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

function PromoteDialog({
  application,
  onClose,
}: {
  application: ApplicationDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const categories = useCategoryOptions();
  const events = useEventOptions();
  const promote = useCreateTopicFromApplication();
  const [categoryId, setCategoryId] = useState('');
  const [eventId, setEventId] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    promote.mutate(
      { applicationId: application.id, categoryId, eventId },
      { onSuccess: (topic) => navigate(`/topics/${topic.id}/edit`) },
    );
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{t('opportunities.makeTopic')}</DialogTitle>
        <DialogDescription>{t('opportunities.makeTopicText')}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={submit}>
          <Field id="promote-category" label={t('topics.filters.category')}>
            <Select
              id="promote-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              required
            >
              <option value="">{t('common.choose')}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="promote-event" label={t('topics.filters.event')}>
            <Select
              id="promote-event"
              value={eventId}
              onChange={(event) => setEventId(event.target.value)}
              required
            >
              <option value="">{t('common.choose')}</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </Select>
          </Field>
          {promote.error && <Alert variant="error">{errorMessage(promote.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={promote.isPending}>
              {t('common.create')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
