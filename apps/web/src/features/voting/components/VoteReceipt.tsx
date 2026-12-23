import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { formatDateTime } from '@/lib/dates';

export function VoteReceipt({
  title,
  votedAt,
  timeZone,
}: {
  title: string;
  votedAt: string;
  timeZone: string | null;
}) {
  const { t } = useTranslation();
  return (
    <Card className="flex flex-col items-center gap-2 p-8 text-center" role="status">
      <CheckCircle2 className="h-12 w-12 text-emerald-800" aria-hidden="true" />
      <p className="text-lg font-semibold text-foreground">{title}</p>
      <p className="text-sm text-muted-foreground">
        {t('voting.receiptTime', { time: formatDateTime(votedAt, timeZone) })}
      </p>
    </Card>
  );
}
