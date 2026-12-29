import {
  calculateVotingWeights,
  isSameFraction,
  type VotingWeightRow,
  type VotingWeightsDto,
} from '@ga-app/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Columns } from '@/components/layout/Columns';
import { EventSwitcher } from '@/components/layout/EventSwitcher';
import { Page } from '@/components/layout/Page';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { ActionBar } from '@/components/ui/action-bar';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SwitchField } from '@/components/ui/fields';
import { NotLoaded } from '@/components/ui/not-loaded';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/AuthContext';
import { apiUrl } from '@/lib/basePath';
import { formatDate, formatDateTime } from '@/lib/dates';
import { useNationalOrganisations } from '@/lib/nationalOrganisations';
import { usePublicConfig } from '@/lib/PublicConfigContext';
import { useCurrentEvent } from '@/lib/useCurrentEvent';
import { explainWeights } from './explainWeights';
import { usePublishWeights, useVotingWeights, useWithdrawWeights } from './queries';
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
  const { event: currentEvent } = useCurrentEvent();
  const [params] = useSearchParams();
  const eventId = params.get('event') ?? currentEvent?.id ?? null;
  const { data, error } = useVotingWeights(eventId);
  const { equalVoteShare } = usePublicConfig().config;
  const weights = data && <Published data={data} />;

  return (
    <Page>
      <PageHeader
        title={t('voting.weights.title')}
        back={{ to: '/voting', label: t('voting.back') }}
        intro={<EventSwitcher event={data?.event} />}
      >
        <p className="max-w-prose text-sm text-muted-foreground">
          {/* Published weights keep the rule they were made with. */}
          {explainWeights(data?.published?.equalShare ?? equalVoteShare, t)}
        </p>
      </PageHeader>
      {!eventId && <Alert variant="info">{t('agenda.noEvent')}</Alert>}
      {eventId && !data && <NotLoaded error={error} />}
      {data && can('organisations.manage') ? (
        <PublicationControls key={data.event.id} data={data}>
          {weights}
        </PublicationControls>
      ) : (
        weights
      )}
    </Page>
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
  const title = t('voting.weights.published', { event: event.name });
  return (
    <Section
      title={title}
      badge={<Badge variant="success">{t('voting.weights.publishedStatus')}</Badge>}
      actions={
        <a
          className={buttonVariants({ variant: 'outline' })}
          href={apiUrl(`/voting-weights/${event.id}/export`)}
          download
        >
          {t('voting.weights.download')}
        </a>
      }
    >
      <p className="text-sm text-muted-foreground">
        {t('voting.weights.publishedInfo', {
          reference: formatDate(published.referenceDate, 'UTC'),
          time: formatDateTime(published.publishedAt),
        })}
      </p>
      <WeightsTable caption={title} rows={published.rows} totalWeight={published.totalWeight} />
    </Section>
  );
}

/** What would be published now, for the people who keep the list, next to what is published. */
function PublicationControls({
  data: { event, dates, published },
  children,
}: {
  data: VotingWeightsDto;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const list = useNationalOrganisations();
  const { equalVoteShare } = usePublicConfig().config;
  const publish = usePublishWeights(event.id);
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

  const current = t('voting.weights.current');
  const controls = (
    <Section title={current}>
      <p className="text-sm text-muted-foreground">
        {t(isPublished ? 'voting.weights.sameAsPublished' : 'voting.weights.currentText')}
      </p>
      {!dates && <Alert variant="info">{t('voting.weights.noDate')}</Alert>}
      {totalWeight === 0 && <Alert variant="info">{t('voting.weights.nothing')}</Alert>}
      {published && !isSameFraction(published.equalShare, equalVoteShare) && (
        <Alert variant="info">
          {t('voting.weights.ruleChanged')} {explainWeights(equalVoteShare, t)}
        </Alert>
      )}
      {dates && (
        <OnlineVotingField
          dates={dates}
          isUpToDate={isUpToDate}
          checked={hasOnlineVoting}
          onChange={setHasOnlineVoting}
        />
      )}
      <ActionBar
        label={current}
        more={[
          published !== null && {
            label: t('voting.weights.withdraw'),
            onSelect: () => setDialog('withdraw'),
            isDestructive: true,
          },
        ]}
      >
        <Button
          disabled={!dates || totalWeight === 0 || isUpToDate}
          onClick={() => setDialog('publish')}
        >
          {t(published ? 'voting.weights.publishAgain' : 'voting.weights.publish')}
        </Button>
        <Link to={LIST_PATH} className={buttonVariants({ variant: 'outline' })}>
          {t('voting.weights.changeValues')}
        </Link>
      </ActionBar>
    </Section>
  );

  return (
    <Columns side="start" size="wide" aside={controls}>
      {children}
      {totalWeight > 0 && !isPublished && (
        <WeightsTable caption={current} rows={rows} totalWeight={totalWeight} />
      )}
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
      <WithdrawDialog
        eventId={event.id}
        open={dialog === 'withdraw'}
        onClose={() => setDialog(null)}
      />
    </Columns>
  );
}

function WithdrawDialog({
  eventId,
  open,
  onClose,
}: {
  eventId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const withdraw = useWithdrawWeights(eventId);
  return (
    <ConfirmDialog
      open={open}
      title={t('voting.weights.withdrawTitle')}
      description={t('voting.weights.withdrawText')}
      confirmLabel={t('voting.weights.withdraw')}
      destructive
      onConfirm={() => withdraw.mutateAsync(undefined)}
      onClose={onClose}
    />
  );
}

/** Online voting has an earlier reference date, and the day decides whether it is time to publish. */
function OnlineVotingField({
  dates,
  isUpToDate,
  checked,
  onChange,
}: {
  dates: NonNullable<VotingWeightsDto['dates']>;
  isUpToDate: boolean;
  checked: boolean;
  onChange: (hasOnlineVoting: boolean) => void;
}) {
  const { t } = useTranslation();
  const reference = checked ? dates.referenceOnline : dates.reference;
  return (
    <>
      <SwitchField
        id="weights-online"
        label={t('voting.weights.onlineVoting')}
        hint={
          <>
            {t('voting.weights.reference', { date: formatDate(reference, 'UTC') })}{' '}
            {t('voting.weights.publishBy', { date: formatDate(dates.publishBy, 'UTC') })}
          </>
        }
        checked={checked}
        onCheckedChange={onChange}
      />
      {!isUpToDate && dates.today < reference && (
        <Alert variant="info">{t('voting.weights.tooEarly')}</Alert>
      )}
      {!isUpToDate && dates.today > dates.publishBy && (
        <Alert variant="warning">{t('voting.weights.tooLate')}</Alert>
      )}
    </>
  );
}
