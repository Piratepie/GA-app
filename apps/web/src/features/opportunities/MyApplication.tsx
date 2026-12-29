import { type ApplicationDto, ApplicationStatus, type OpportunityDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Steps } from '@/components/ui/steps';
import { useAuth } from '@/lib/AuthContext';
import { formatDate } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { ApplicationContent } from './ApplicationContent';
import { ApplicationForm } from './ApplicationForm';
import { useWithdrawApplication } from './queries';

export function MyApplication({
  opportunity,
  application,
}: {
  opportunity: OpportunityDto;
  application: ApplicationDto;
}) {
  const { t } = useTranslation();
  return (
    <section
      id={`application-${application.id}`}
      tabIndex={-1}
      aria-labelledby="own-application"
      className="max-w-3xl scroll-mt-24 space-y-4"
    >
      <h2 id="own-application" className="text-lg font-semibold">
        {t('opportunities.myApplication')}
      </h2>
      <ApplicationSteps application={application} />
      <ApplicantDetails opportunity={opportunity} application={application} />
    </section>
  );
}

/** What happened to the application, so that somebody who waits knows what comes. */
function ApplicationSteps({ application }: { application: ApplicationDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { status, createdAt, approvedAt, rejectedAt } = application;
  const isAnswered = status !== ApplicationStatus.PENDING;
  const answeredAt = status === ApplicationStatus.APPROVED ? approvedAt : rejectedAt;
  return (
    <Steps
      isRow
      currentId={isAnswered ? 'answer' : 'review'}
      steps={[
        {
          id: 'sent',
          title: t('opportunities.sent'),
          detail: formatDate(createdAt, config.timezone),
          isDone: true,
        },
        {
          id: 'review',
          title: t('opportunities.applicationStatus.PENDING'),
          isDone: isAnswered,
        },
        {
          id: 'answer',
          title: t(
            isAnswered ? `opportunities.applicationStatus.${status}` : 'opportunities.answer',
          ),
          detail: isAnswered && answeredAt ? formatDate(answeredAt, config.timezone) : null,
        },
      ]}
    />
  );
}

export function ApplicantDetails({
  opportunity,
  application,
}: {
  opportunity: OpportunityDto;
  application: ApplicationDto;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const withdraw = useWithdrawApplication(opportunity.id, application.id);
  const canChange =
    !opportunity.isClosed && !user?.isBanned && application.status !== ApplicationStatus.APPROVED;

  return (
    <>
      {application.status !== ApplicationStatus.PENDING && application.reviewMessage && (
        <Alert variant={application.status === ApplicationStatus.APPROVED ? 'success' : 'warning'}>
          <span className="whitespace-pre-wrap">{application.reviewMessage}</span>
        </Alert>
      )}
      {editing ? (
        <ApplicationForm
          opportunity={opportunity}
          application={application}
          onDone={() => setEditing(false)}
        />
      ) : (
        <>
          <ApplicationContent application={application} />
          {canChange && (
            <div className="flex flex-wrap gap-2">
              {application.status === ApplicationStatus.REJECTED && (
                <Button onClick={() => setEditing(true)}>{t('opportunities.improve')}</Button>
              )}
              <Button variant="outline" onClick={() => setWithdrawing(true)}>
                {t('opportunities.withdraw')}
              </Button>
            </div>
          )}
        </>
      )}
      <ConfirmDialog
        open={withdrawing}
        title={t('opportunities.withdrawTitle')}
        description={t('opportunities.withdrawText')}
        confirmLabel={t('opportunities.withdraw')}
        destructive
        onClose={() => setWithdrawing(false)}
        onConfirm={() => withdraw.mutateAsync(undefined)}
      />
    </>
  );
}
