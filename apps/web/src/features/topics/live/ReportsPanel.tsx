import type { LiveMessageDto } from '@ga-app/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useErrorMessage } from '@/lib/useErrorMessage';
import { useDecideReports, useReports } from '../api';
import { messageLink, questionLink } from '../links';
import { groupReports, type ReportedMessage } from './groupReports';

/** For moderators: which live questions people reported as already answered elsewhere. */
export function ReportsPanel({
  topicId,
  messages,
}: {
  topicId: string;
  messages: LiveMessageDto[];
}) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const reports = useReports(topicId);
  const decide = useDecideReports(topicId);
  const reported = groupReports(reports.data?.reports ?? [], messages);
  const error = decide.error ?? reports.error;

  return (
    <section aria-labelledby={reported.length > 0 ? 'reports-title' : undefined}>
      <p role="status" className="sr-only">
        {reported.length > 0 && t('topics.reports.title', { count: reported.length })}
      </p>
      {error && <Alert variant="error">{errorMessage(error)}</Alert>}
      {reported.length > 0 && (
        <Card className="space-y-3 p-5">
          <h2 id="reports-title" className="text-lg font-semibold">
            {t('topics.reports.title', { count: reported.length })}
          </h2>
          <p className="text-sm text-muted-foreground">{t('topics.reports.intro')}</p>
          <ul className="divide-y divide-border">
            {reported.map((item) => (
              <ReportedQuestion
                key={item.message.id}
                topicId={topicId}
                reported={item}
                isBusy={decide.isPending}
                onConfirm={(reportId) => decide.mutate({ confirm: reportId })}
                onDismiss={(reportIds) => decide.mutate({ dismiss: reportIds })}
              />
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

function ReportedQuestion({
  topicId,
  reported: { message, places },
  isBusy,
  onConfirm,
  onDismiss,
}: {
  topicId: string;
  reported: ReportedMessage;
  isBusy: boolean;
  onConfirm: (reportId: string) => void;
  onDismiss: (reportIds: string[]) => void;
}) {
  const { t } = useTranslation();
  const question = message.summary ?? '';
  return (
    <li className="space-y-3 py-4 last:pb-0">
      <h3 className="font-semibold">
        <Link
          to={messageLink(topicId, message.id)}
          className="flex min-h-11 items-center underline underline-offset-4"
        >
          <span className="min-w-0 break-words">{question}</span>
        </Link>
      </h3>
      <ul className="space-y-3">
        {places.map((reports) => {
          const [{ id, question: answered }] = reports;
          const notes = reports.filter((report) => report.note !== '');
          return (
            <li key={id} className="space-y-2 rounded-lg border border-border bg-surface p-3">
              {answered && (
                <a
                  href={questionLink(answered.topic.id, answered.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center text-sm font-medium text-esn-cyan-text underline underline-offset-4"
                >
                  <span className="min-w-0 break-words">
                    {answered.topic.name}: {answered.summary}
                    <span className="sr-only"> {t('topics.similar.newTab')}</span>
                  </span>
                </a>
              )}
              {notes.map((report) => (
                <p key={report.id} className="text-base break-words whitespace-pre-wrap">
                  {report.note}
                </p>
              ))}
              {!answered && notes.length === 0 && (
                <p className="text-sm">{t('topics.reports.noPlace')}</p>
              )}
              <p className="text-xs break-words text-muted-foreground">
                {t('topics.reports.by', {
                  names: reports.map((report) => report.reporter.name).join(', '),
                })}
              </p>
              <Button
                variant="outline"
                disabled={isBusy}
                aria-label={t('topics.reports.confirmLabel', { question })}
                onClick={() => onConfirm(id)}
              >
                {t('topics.reports.confirm')}
              </Button>
            </li>
          );
        })}
      </ul>
      <Button
        variant="ghost"
        disabled={isBusy}
        aria-label={t('topics.reports.dismissLabel', { question })}
        onClick={() => onDismiss(places.flat().map((report) => report.id))}
      >
        {t('topics.reports.dismiss')}
      </Button>
    </li>
  );
}
