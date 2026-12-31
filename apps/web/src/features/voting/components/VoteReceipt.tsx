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
    <div className="flex flex-col items-center gap-2 py-5 text-center" role="status">
      <CheckCircle2 className="h-12 w-12 text-success" aria-hidden="true" />
      <p className="text-lg font-semibold text-foreground">{title}</p>
      <p className="text-sm text-muted-foreground">
        {t('voting.receiptTime', { time: formatDateTime(votedAt, timeZone) })}{' '}
        {t(isSecret ? 'voting.receiptSecret' : 'voting.receiptPublic')}
      </p>
    </div>
  );
}
