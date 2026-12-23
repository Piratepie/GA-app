import type { ApplicationDto, OpportunityDto } from '@ga-app/shared';
import { ArrowDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { AttachmentList } from '@/components/attachments/AttachmentList';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RichText } from '@/components/ui/rich-text';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { LinkedDates } from '@/features/calendar';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useLinkedElement } from '@/lib/useLinkedElement';
import { ApplicationForm } from './ApplicationForm';
import {
  type OpportunityAction,
  useApplications,
  useDeleteOpportunity,
  useOpportunity,
  useOpportunityAction,
} from './api';
import { OpportunityStatusBadge } from './components';
import { MyApplication } from './MyApplication';
import { ReviewList } from './ReviewList';

export function OpportunityPage() {
  const { id = '' } = useParams();
  const errorMessage = useErrorMessage();
  const opportunity = useOpportunity(id);
  const applications = useApplications(id);
  const error = opportunity.error ?? applications.error;

  if (error) return <Alert variant="error">{errorMessage(error)}</Alert>;
  if (!opportunity.data || !applications.data) return <Skeleton className="h-64 w-full" />;
  return (
    <div className="space-y-6">
      <Overview opportunity={opportunity.data} />
      <LinkedDates type="OPPORTUNITY" id={id} name={opportunity.data.name} />
      <Applications opportunity={opportunity.data} applications={applications.data.applications} />
    </div>
  );
}

function Overview({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  return (
    <Card className="space-y-5 p-5">
      <div className="space-y-3">
        <OpportunityStatusBadge opportunity={opportunity} />
        <h1 className="text-2xl font-bold tracking-tight break-words">{opportunity.name}</h1>
        {!opportunity.isClosed && opportunity.willCloseAt && (
          <p className="text-sm text-muted-foreground">
            {t('opportunities.applyUntil', {
              time: formatDateTime(opportunity.willCloseAt, config.timezone),
            })}
          </p>
        )}
      </div>
      {opportunity.canManage && <ManagerActions opportunity={opportunity} />}
      {opportunity.numOfApplications !== undefined && (
        <a
          href="#applications"
          className="inline-flex min-h-11 items-center gap-2 font-semibold text-esn-cyan-text underline underline-offset-4"
        >
          {t('opportunities.applicationCount', { count: opportunity.numOfApplications })}
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
      <RichText html={opportunity.content} />
      {opportunity.attachments.length > 0 && (
        <section aria-labelledby="opportunity-attachments" className="space-y-2">
          <h2 id="opportunity-attachments" className="font-semibold">
            {t('attachments.title')}
          </h2>
          <AttachmentList attachments={opportunity.attachments} />
        </section>
      )}
      {opportunity.contactEmail && (
        <p className="text-sm">
          {t('opportunities.questions')}{' '}
          <a
            href={`mailto:${opportunity.contactEmail}`}
            className="font-medium break-all text-esn-cyan-text underline underline-offset-4"
          >
            {opportunity.contactEmail}
          </a>
        </p>
      )}
    </Card>
  );
}

function Applications({
  opportunity,
  applications,
}: {
  opportunity: OpportunityDto;
  applications: ApplicationDto[];
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [applying, setApplying] = useState(false);
  const linkedId = useLinkedElement('application', true);
  const isGone = linkedId !== null && !applications.some(({ id }) => id === linkedId);
  const own = applications.find((application) => application.isOwn);
  const canApply = !opportunity.isClosed && !opportunity.isDraft && !own && !user?.isBanned;

  return (
    <>
      {isGone && <Alert variant="warning">{t('opportunities.applicationGone')}</Alert>}
      {own && <MyApplication opportunity={opportunity} application={own} />}
      {canApply &&
        (applying ? (
          <Card className="space-y-4 p-5">
            <h2 className="text-xl font-bold">{t('opportunities.apply')}</h2>
            <ApplicationForm opportunity={opportunity} onDone={() => setApplying(false)} />
          </Card>
        ) : (
          <Button size="lg" className="w-full sm:w-auto" onClick={() => setApplying(true)}>
            {t('opportunities.apply')}
          </Button>
        ))}
      {opportunity.canManage && (
        <ReviewList opportunity={opportunity} applications={applications} linkedId={linkedId} />
      )}
    </>
  );
}

function ManagerActions({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { notify } = useToast();
  const errorMessage = useErrorMessage();
  const { can } = useAuth();
  const action = useOpportunityAction(opportunity.id);
  const remove = useDeleteOpportunity(opportunity.id);
  const [deleting, setDeleting] = useState(false);
  const [showStatistics, setShowStatistics] = useState(false);

  const run = async (name: OpportunityAction) => {
    try {
      const result = await action.mutateAsync(name);
      if (name === 'duplicate') navigate(`/opportunities/${result.id}/edit`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };
  const actionButton = (name: OpportunityAction, label: string) => (
    <Button variant="outline" disabled={action.isPending} onClick={() => void run(name)}>
      {label}
    </Button>
  );

  const menuAction = (name: OpportunityAction, label: string) => ({
    label,
    disabled: action.isPending,
    onSelect: () => void run(name),
  });

  return (
    <>
      <ActionBar
        label={t('opportunities.manage')}
        more={[
          can('statistics.view') && {
            label: t('statistics.title'),
            onSelect: () => setShowStatistics(true),
          },
          opportunity.canAdminister && menuAction('duplicate', t('topics.admin.duplicate')),
          opportunity.archivedAt
            ? menuAction('unarchive', t('common.unarchive'))
            : menuAction('archive', t('common.archive')),
          opportunity.canAdminister && {
            label: t('common.delete'),
            onSelect: () => setDeleting(true),
            isDestructive: true,
          },
        ]}
      >
        {!opportunity.archivedAt &&
          (opportunity.isClosed
            ? actionButton('open', t('opportunities.open'))
            : actionButton('close', t('opportunities.close')))}
        <Link
          to={`/opportunities/${opportunity.id}/edit`}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('common.edit')}
        </Link>
      </ActionBar>
      <ConfirmDialog
        open={deleting}
        title={t('opportunities.deleteTitle')}
        description={t('opportunities.deleteText')}
        confirmLabel={t('common.delete')}
        destructive
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await remove.mutateAsync();
          navigate('/opportunities');
        }}
      />
      {showStatistics && (
        <StatisticsDialog
          entityType="OPPORTUNITIES"
          entityId={opportunity.id}
          onClose={() => setShowStatistics(false)}
        />
      )}
    </>
  );
}
