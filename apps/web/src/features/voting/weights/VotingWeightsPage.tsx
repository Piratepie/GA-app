import {
  calculateVotingWeights,
  isSameFraction,
  type VotingWeightRow,
  type VotingWeightsDto,
} from '@ga-app/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { NotLoaded } from '@/components/ui/not-loaded';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { formatDate, formatDateTime } from '@/lib/dates';
import { useNationalOrganisations } from '@/lib/nationalOrganisations';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useEventOptions } from '@/lib/useEventOptions';
import { usePublishWeights, useVotingWeights, useWithdrawWeights } from './api';
import { explainWeights } from './explainWeights';
import { WeightsTable } from './WeightsTable';

const LIST_PATH = '/configurations?tab=organisations';

const isSame = (a: readonly VotingWeightRow[], b: readonly VotingWeightRow[]) =>
  JSON.stringify(
    a.map(({ code, sectionCount, hasVotingRight }) => [code, sectionCount, hasVotingRight]).sort(),
  ) ===
  JSON.stringify(
    b.map(({ code, sectionCount, hasVotingRight }) => [code, sectionCount, hasVotingRight]).sort(),
  );

export function VotingWeightsPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const errorMessage = useErrorMessage();
  const events = useEventOptions();
  const { event: currentEvent } = useCurrentEvent();
  const [params, setParams] = useSearchParams();
  const eventId = params.get('event') ?? currentEvent?.id ?? null;
  const { data, error, isLoading } = useVotingWeights(eventId);
  const { equalVoteShare } = usePublicConfig().config;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('voting.weights.title')}
        back={{ to: '/voting', label: t('voting.back') }}
        // Published weights keep the rule they were made with.
        intro={explainWeights(data?.published?.equalShare ?? equalVoteShare, t)}
      />
      {eventId ? (
        <div className="max-w-sm">
          <Field id="weights-event" label={t('agenda.event')}>
            <Select
              id="weights-event"
              value={eventId}
              onChange={(change) => setParams({ event: change.target.value }, { replace: true })}
            >
              {/* An archived event is not in the list, but a link to it still works. */}
              {data && !events.some((event) => event.id === eventId) && (
                <option value={eventId}>{data.event.name}</option>
              )}
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      ) : (
        <Alert variant="info">{t('agenda.noEvent')}</Alert>
      )}
      {isLoading && <Skeleton className="h-64 w-full" />}
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {data && (
        <>
          <Published data={data} />
          {can('organisations.manage') && <PublishCard key={data.event.id} data={data} />}
        </>
      )}
    </div>
  );
}

function Published({ data: { event, dates, published } }: { data: VotingWeightsDto }) {
  const { t } = useTranslation();
  if (!published) {
    return (
      <Alert variant="info">
        {t('voting.weights.notPublished')}{' '}
        {dates && t('voting.weights.publishBy', { date: formatDate(dates.publishBy, 'UTC') })}
      </Alert>
    );
  }
  return (
    <Card>
      <CardHeader className="justify-between gap-4 sm:flex-row sm:items-start">
        <div className="space-y-1">
          <CardTitle>{t('voting.weights.published', { event: event.name })}</CardTitle>
          <CardDescription>
            {t('voting.weights.publishedInfo', {
              reference: formatDate(published.referenceDate, 'UTC'),
              time: formatDateTime(published.publishedAt),
            })}
          </CardDescription>
        </div>
        <a
          className={buttonVariants({ variant: 'outline', className: 'shrink-0' })}
          href={apiUrl(`/voting-weights/${event.id}/export`)}
          download
        >
          {t('voting.weights.download')}
        </a>
      </CardHeader>
      <CardContent>
        <WeightsTable
          caption={t('voting.weights.published', { event: event.name })}
          rows={published.rows}
          totalWeight={published.totalWeight}
        />
      </CardContent>
    </Card>
  );
}

/** What would be published now, for the people who keep the list. */
function PublishCard({ data: { event, dates, published } }: { data: VotingWeightsDto }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const list = useNationalOrganisations();
  const { equalVoteShare } = usePublicConfig().config;
  const publish = usePublishWeights(event.id);
  const withdraw = useWithdrawWeights(event.id);
  const [hasOnlineVoting, setHasOnlineVoting] = useState(
    dates !== null &&
      published?.referenceDate === dates.referenceOnline &&
      dates.referenceOnline !== dates.reference,
  );
  const [dialog, setDialog] = useState<'publish' | 'withdraw' | null>(null);

  if (!list.data) return <NotLoaded error={list.error} />;
  const { rows, totalWeight } = calculateVotingWeights(list.data.organisations, equalVoteShare);
  const isPublished =
    published !== null &&
    isSameFraction(published.equalShare, equalVoteShare) &&
    isSame(rows, published.rows);
  const reference = dates && (hasOnlineVoting ? dates.referenceOnline : dates.reference);
  const isUpToDate = isPublished && published.referenceDate === reference;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('voting.weights.current')}</CardTitle>
        <CardDescription>
          {t(isPublished ? 'voting.weights.sameAsPublished' : 'voting.weights.currentText')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!dates && <Alert variant="info">{t('voting.weights.noDate')}</Alert>}
        {totalWeight === 0 && <Alert variant="info">{t('voting.weights.nothing')}</Alert>}
        {published && !isSameFraction(published.equalShare, equalVoteShare) && (
          <Alert variant="info">
            {t('voting.weights.ruleChanged')} {explainWeights(equalVoteShare, t)}
          </Alert>
        )}
        {dates && reference && (
          <div className="space-y-2 text-sm">
            <div className="flex min-h-11 items-center gap-3">
              <Switch
                id="weights-online"
                checked={hasOnlineVoting}
                onCheckedChange={setHasOnlineVoting}
              />
              <Label htmlFor="weights-online">{t('voting.weights.onlineVoting')}</Label>
            </div>
            <p>
              {t('voting.weights.reference', { date: formatDate(reference, 'UTC') })}{' '}
              {t('voting.weights.publishBy', { date: formatDate(dates.publishBy, 'UTC') })}
            </p>
            {!isUpToDate && dates.today < reference && (
              <Alert variant="info">{t('voting.weights.tooEarly')}</Alert>
            )}
            {!isUpToDate && dates.today > dates.publishBy && (
              <Alert variant="warning">{t('voting.weights.tooLate')}</Alert>
            )}
          </div>
        )}
        {totalWeight > 0 && !isPublished && (
          <WeightsTable
            caption={t('voting.weights.current')}
            rows={rows}
            totalWeight={totalWeight}
          />
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!dates || totalWeight === 0 || isUpToDate}
            onClick={() => setDialog('publish')}
          >
            {t(published ? 'voting.weights.publishAgain' : 'voting.weights.publish')}
          </Button>
          <Link to={LIST_PATH} className={buttonVariants({ variant: 'outline' })}>
            {t('voting.weights.changeValues')}
          </Link>
          {published && (
            <Button variant="outline" onClick={() => setDialog('withdraw')}>
              {t('voting.weights.withdraw')}
            </Button>
          )}
        </div>
      </CardContent>
      <ConfirmDialog
        open={dialog === 'publish'}
        title={t('voting.weights.publishTitle', { event: event.name })}
        description={t(
          published ? 'voting.weights.publishAgainText' : 'voting.weights.publishText',
        )}
        confirmLabel={t('voting.weights.publish')}
        onConfirm={async () => {
          await publish.mutateAsync({
            hasOnlineVoting,
            equalShare: equalVoteShare,
            basis: rows.map(({ code, sectionCount, hasVotingRight }) => ({
              code,
              sectionCount,
              hasVotingRight,
            })),
          });
          notify(t('voting.weights.publishedMessage'), 'success');
        }}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'withdraw'}
        title={t('voting.weights.withdrawTitle')}
        description={t('voting.weights.withdrawText')}
        confirmLabel={t('voting.weights.withdraw')}
        destructive
        onConfirm={() => withdraw.mutateAsync(undefined)}
        onClose={() => setDialog(null)}
      />
    </Card>
  );
}
