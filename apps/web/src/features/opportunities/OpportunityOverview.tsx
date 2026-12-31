import type { OpportunityDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { AttachmentList } from '@/components/attachments/AttachmentList';
import { Columns } from '@/components/layout/Columns';
import { Section } from '@/components/layout/Section';
import { Badge } from '@/components/ui/badge';
import { RichText } from '@/components/ui/rich-text';
import { LinkedDates } from '@/features/calendar';
import { formatDateTime, formatDeadline } from '@/lib/dates';
import { usePublicConfig } from '@/lib/PublicConfigContext';

export function OpportunityOverview({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  return (
    <Columns
      aside={
        <>
          <WhatToHandIn opportunity={opportunity} />
          {opportunity.contactEmail && (
            <p className="text-sm">
              {t('opportunities.questions')}{' '}
              <a
                href={`mailto:${opportunity.contactEmail}`}
                className="font-medium wrap-anywhere text-esn-cyan-text underline underline-offset-4"
              >
                {opportunity.contactEmail}
              </a>
            </p>
          )}
          <LinkedDates type="OPPORTUNITY" id={opportunity.id} name={opportunity.name} />
        </>
      }
    >
      <div className="empty:hidden">
        <RichText html={opportunity.content} />
      </div>
      {opportunity.attachments.length > 0 && (
        <Section title={t('attachments.title')}>
          <AttachmentList attachments={opportunity.attachments} />
        </Section>
      )}
    </Columns>
  );
}

export function Deadline({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  const { config } = usePublicConfig();
  const { willOpenAt, willCloseAt, isClosed } = opportunity;
  const closedAt = opportunity.closedAt ?? willCloseAt;

  if (isClosed && !willOpenAt) {
    return (
      closedAt && (
        <p className="text-sm text-muted-foreground">
          {t('opportunities.closedOn', { time: formatDateTime(closedAt, config.timezone) })}
        </p>
      )
    );
  }
  if (!willOpenAt && !willCloseAt) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
      <dl className="flex flex-wrap gap-x-6 gap-y-1">
        {willOpenAt && <Moment label={t('opportunities.opensAt')} at={willOpenAt} />}
        {willCloseAt && <Moment label={t('opportunities.openUntil')} at={willCloseAt} />}
      </dl>
      <p className="text-muted-foreground">
        {t('opportunities.timeZone', { zone: config.timezone })}
      </p>
    </div>
  );
}

function Moment({ label, at }: { label: string; at: string }) {
  const { config } = usePublicConfig();
  return (
    <div className="flex flex-wrap gap-x-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">
        <time dateTime={at}>{formatDeadline(at, config.timezone)}</time>
      </dd>
    </div>
  );
}

/** Shown before somebody applies, so that they can prepare everything first. */
function WhatToHandIn({ opportunity }: { opportunity: OpportunityDto }) {
  const { t } = useTranslation();
  return (
    <Section title={t('opportunities.whatToHandIn')}>
      <ul>
        <HandInItem name={t('opportunities.motivationItem')} required isPublic />
        {opportunity.expectedAttachments.map((file) => (
          <HandInItem key={file.name} {...file} />
        ))}
      </ul>
      <p className="max-w-xl text-sm text-muted-foreground">{t('opportunities.whoSeesWhat')}</p>
    </Section>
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
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
      <span className="min-w-0 break-words">{name}</span>
      <span className="flex flex-wrap gap-2">
        <Badge variant={required ? 'default' : 'secondary'}>
          {t(required ? 'opportunities.required' : 'opportunities.optional')}
        </Badge>
        <Badge>{t(isPublic ? 'opportunities.public' : 'opportunities.private')}</Badge>
      </span>
    </li>
  );
}
