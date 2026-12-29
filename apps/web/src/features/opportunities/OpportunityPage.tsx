import type { ApplicationDto, OpportunityDto } from '@ga-app/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { EditButton } from '@/components/ui/edit-button';
import { TabSet } from '@/components/ui/tabs';
import { useAuth } from '@/lib/AuthContext';
import { goToElement } from '@/lib/useLinkedElement';
import { useNotifyError } from '@/lib/useNotifyError';
import { usePageTab } from '@/lib/usePageTab';
import { ApplicationForm } from './ApplicationForm';
import { OpportunityStatusBadge } from './components';
import type { OpportunityAction } from './domain/opportunity';
import { MyApplication } from './MyApplication';
import { Deadline, OpportunityOverview } from './OpportunityOverview';
import {
  useApplications,
  useDeleteOpportunity,
  useOpportunity,
  useOpportunityAction,
} from './queries';
import { ReviewList } from './ReviewList';

export function OpportunityPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const opportunity = useOpportunity(id);
  const applications = useApplications(id);
  const { user } = useAuth();
  const [applying, setApplying] = useState(false);
  const error = opportunity.error ?? applications.error;

  if (!opportunity.data || !applications.data) return <PageNotLoaded error={error} />;
  const call = opportunity.data;
  const own = applications.data.applications.some((application) => application.isOwn);
  const canApply = !call.isClosed && !call.isDraft && !own && !user?.isBanned;
  return (
    <Page>
      <PageHeader
        title={call.name}
        back={{ to: '/opportunities', label: t('opportunities.back') }}
        badges={<OpportunityStatusBadge opportunity={call} />}
        actions={
          <>
            {call.canManage && <ManagerActions opportunity={call} />}
            {canApply && !applying && (
              <Button onClick={() => setApplying(true)}>{t('opportunities.apply')}</Button>
            )}
          </>
        }
      >
        <Deadline opportunity={call} />
      </PageHeader>
      {applying && canApply ? (
        <Apply opportunity={call} onDone={() => setApplying(false)} />
      ) : (
        <Parts opportunity={call} applications={applications.data.applications} />
      )}
    </Page>
  );
}

/** The call, and in a tab of their own the applications that somebody may see. */
function Parts({
  opportunity,
  applications,
}: {
  opportunity: OpportunityDto;
  applications: ApplicationDto[];
}) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const linkedId = params.get('application');
  const { canManage } = opportunity;
  const own = applications.find((application) => application.isOwn);
  const isGone = linkedId !== null && !applications.some(({ id }) => id === linkedId);
  const tabs = [
    {
      id: 'call',
      label: t('opportunities.callTab'),
      content: <OpportunityOverview opportunity={opportunity} />,
    },
    ...(canManage
      ? [
          {
            id: 'applications',
            label: t('opportunities.applicationsTab', { count: applications.length }),
            content: <ReviewList opportunity={opportunity} applications={applications} />,
          },
        ]
      : own
        ? [
            {
              id: 'application',
              label: t('opportunities.myApplication'),
              content: <MyApplication opportunity={opportunity} application={own} />,
            },
          ]
        : []),
  ];
  // Who applied comes back for the answer, and a link to an application is about that one.
  const opensApplications = canManage ? linkedId !== null && !isGone : own !== undefined;
  const [tab, openTab] = usePageTab(tabs, tabs.at(opensApplications ? -1 : 0)?.id);

  return (
    <>
      {isGone && <Alert variant="warning">{t('opportunities.applicationGone')}</Alert>}
      <TabSet tabs={tabs} value={tab} onValueChange={openTab} />
    </>
  );
}

/** Takes the place of the call, so it moves the reader and the keyboard there. */
function Apply({ opportunity, onDone }: { opportunity: OpportunityDto; onDone: () => void }) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => goToElement(heading.current), []);
  return (
    <section aria-labelledby="apply-heading" className="max-w-3xl space-y-3 pt-4">
      <h2
        id="apply-heading"
        ref={heading}
        tabIndex={-1}
        className="scroll-mt-24 text-lg font-semibold outline-none"
      >
        {t('opportunities.apply')}
      </h2>
      <ApplicationForm opportunity={opportunity} onDone={onDone} />
    </section>
  );
}

function ManagerActions({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const notifyError = useNotifyError();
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
      notifyError(err);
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
        align="end"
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
        <EditButton to={`/opportunities/${opportunity.id}/edit`} />
      </ActionBar>
      {deleting && (
        <DeleteDialog
          title={t('opportunities.deleteTitle')}
          description={t('opportunities.deleteText')}
          onClose={() => setDeleting(false)}
          onDelete={async () => {
            await remove.mutateAsync();
            navigate('/opportunities');
          }}
        />
      )}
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
