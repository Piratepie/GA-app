import type { ApplicationDto, OpportunityDto } from '@ga-app/shared';
import { ArrowDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { AttachmentList } from '@/components/attachments/AttachmentList';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageNotLoaded } from '@/components/layout/PageNotLoaded';
import { StatisticsDialog } from '@/components/statistics/StatisticsDialog';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RichText } from '@/components/ui/rich-text';
import { useToast } from '@/components/ui/toast';
import { LinkedDates } from '@/features/calendar';
import { useAuth } from '@/lib/AuthContext';
import { formatDateTime, formatDeadline } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { goToElement, useLinkedElement } from '@/lib/useLinkedElement';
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
  const { t } = useTranslation();
  const opportunity = useOpportunity(id);
  const applications = useApplications(id);
  const { user } = useAuth();
  const [applying, setApplying] = useState(false);
  const error = opportunity.error ?? applications.error;

  if (!opportunity.data || !applications.data) return <PageNotLoaded error={error} />;
  const { isClosed, isDraft } = opportunity.data;
  const hasApplied = applications.data.applications.some((application) => application.isOwn);
  const canApply = !isClosed && !isDraft && !hasApplied && !user?.isBanned;
  const applyButton = canApply && !applying && (
    <Button size="lg" className="w-full sm:w-auto" onClick={() => setApplying(true)}>
      {t('opportunities.apply')}
    </Button>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={opportunity.data.name}
        back={{ to: '/opportunities', label: t('opportunities.back') }}
        badges={<OpportunityStatusBadge opportunity={opportunity.data} />}
      >
        <div className="flex flex-wrap items-center gap-4">
          <Deadline opportunity={opportunity.data} />
          {applyButton}
        </div>
        {opportunity.data.canManage && <ManagerActions opportunity={opportunity.data} />}
      </PageHeader>
      <Overview opportunity={opportunity.data} />
      <LinkedDates type="OPPORTUNITY" id={id} name={opportunity.data.name} />
      {/* Again, for who reads everything first. */}
      {applyButton}
      {canApply && applying && (
        <Apply opportunity={opportunity.data} onDone={() => setApplying(false)} />
      )}
      <Applications opportunity={opportunity.data} applications={applications.data.applications} />
    </div>
  );
}

function Overview({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  return (
    <Card className="space-y-5 p-5">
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
      <WhatToHandIn opportunity={opportunity} />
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

function Deadline({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { willOpenAt, willCloseAt, isClosed } = opportunity;
  const closedAt = opportunity.closedAt ?? willCloseAt;

  if (isClosed && !willOpenAt) {
    return (
      closedAt && (
        <p className="text-base text-muted-foreground">
          {t('opportunities.closedOn', { time: formatDateTime(closedAt, config.timezone) })}
        </p>
      )
    );
  }
  if (!willOpenAt && !willCloseAt) return null;
  return (
    <div className="w-fit space-y-2 rounded-lg border border-border bg-surface px-4 py-3">
      {willOpenAt && <Moment label={t('opportunities.opensAt')} at={willOpenAt} />}
      {willCloseAt && <Moment label={t('opportunities.openUntil')} at={willCloseAt} />}
      <p className="text-sm text-muted-foreground">
        {t('opportunities.timeZone', { zone: config.timezone })}
      </p>
    </div>
  );
}

function Moment({ label, at }: { label: string; at: string }) {
  const { config } = usePublicConfig();
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold">
        <time dateTime={at}>{formatDeadline(at, config.timezone)}</time>
      </p>
    </div>
  );
}

/** Shown before somebody applies, so that they can prepare everything first. */
function WhatToHandIn({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="opportunity-hand-in" className="space-y-2">
      <h2 id="opportunity-hand-in" className="font-semibold">
        {t('opportunities.whatToHandIn')}
      </h2>
      <ul className="max-w-xl divide-y divide-border rounded-lg border border-border">
        <HandInItem name={t('opportunities.motivationItem')} required isPublic />
        {opportunity.expectedAttachments.map((file) => (
          <HandInItem key={file.name} {...file} />
        ))}
      </ul>
      <p className="max-w-xl text-sm text-muted-foreground">{t('opportunities.whoSeesWhat')}</p>
    </section>
  );
}

function HandInItem({
  name,
  required,
  isPublic,
}: {
  name: string;
  required: boolean;
  isPublic: boolean;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-base">
      <span className="min-w-0 break-words">{name}</span>
      <span className="flex flex-wrap gap-2">
        <Badge variant={required ? 'default' : 'outline'}>
          {t(required ? 'opportunities.required' : 'opportunities.optional')}
        </Badge>
        <Badge>{t(isPublic ? 'opportunities.public' : 'opportunities.private')}</Badge>
      </span>
    </li>
  );
}

/** Opens below the page, so it takes the reader and the keyboard there. */
function Apply({ opportunity, onDone }: { opportunity: OpportunityDto; onDone: () => void }) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => goToElement(heading.current), []);
  return (
    <Card className="space-y-4 p-5">
      <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 text-xl font-bold">
        {t('opportunities.apply')}
      </h2>
      <ApplicationForm opportunity={opportunity} onDone={onDone} />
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
  const linkedId = useLinkedElement('application', true);
  const isGone = linkedId !== null && !applications.some(({ id }) => id === linkedId);
  const own = applications.find((application) => application.isOwn);

  return (
    <>
      {isGone && <Alert variant="warning">{t('opportunities.applicationGone')}</Alert>}
      {own && <MyApplication opportunity={opportunity} application={own} />}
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
