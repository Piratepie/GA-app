import type { ApplicationDto, OpportunityDto } from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useAuth } from '@/lib/AuthContext';
import { ApplicationContent } from './ApplicationContent';
import { ApplicationForm } from './ApplicationForm';
import { useWithdrawApplication } from './api';
import { ApplicationStatusBadge } from './components';

export function MyApplication({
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
  const canChange = !opportunity.isClosed && !user?.isBanned && application.status !== 'APPROVED';

  return (
    <Card
      // Somebody who manages this opportunity finds it in the list of applications.
      id={opportunity.canManage ? undefined : `application-${application.id}`}
      tabIndex={-1}
      className="scroll-mt-24 space-y-4 p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">{t('opportunities.myApplication')}</h2>
        <ApplicationStatusBadge status={application.status} />
      </div>
      {application.status !== 'PENDING' && application.reviewMessage && (
        <Alert variant={application.status === 'APPROVED' ? 'success' : 'warning'}>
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
              {application.status === 'REJECTED' && (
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
    </Card>
  );
}
