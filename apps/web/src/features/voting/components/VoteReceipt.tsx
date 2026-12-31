import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/dates';

export function VoteReceipt({
  title,
  votedAt,
  timeZone,
  isSecret,
}: {
  title: string;
  votedAt: string;
  timeZone: string | null;
  isSecret: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1" role="status">
      <p className="flex items-center gap-2 text-xl font-semibold text-success">
        <CheckCircle2 className="size-6 shrink-0" aria-hidden="true" />
        {title}
      </p>
      <p className="text-sm text-muted-foreground">
        {t('voting.receiptTime', { time: formatDateTime(votedAt, timeZone) })}{' '}
        {t(isSecret ? 'voting.receiptSecret' : 'voting.receiptPublic')}
      </p>
    </div>
  );
}
