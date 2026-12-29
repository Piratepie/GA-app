import type { LiveMessageDto, LiveMessageReportDto } from '@ga-app/shared';

export interface ReportedMessage {
  message: LiveMessageDto;
  /** One entry for each written question, and one for each report that names none. */
  places: [LiveMessageReportDto, ...LiveMessageReportDto[]][];
}

/** Many people can report the same question, and often they point at the same answer. */
export function groupReports(
  reports: readonly LiveMessageReportDto[],
  messages: readonly LiveMessageDto[],
): ReportedMessage[] {
  const reported = new Map<string, Map<string, ReportedMessage['places'][number]>>();
  for (const report of reports) {
    const places = reported.get(report.messageId) ?? new Map();
    const key = report.question?.id ?? report.id;
    const place = places.get(key);
    if (place) place.push(report);
    else places.set(key, [report]);
    reported.set(report.messageId, places);
  }
  return [...reported].flatMap(([id, places]) => {
    const message = messages.find((item) => item.id === id);
    return message && message.completedAt === null
      ? [{ message, places: [...places.values()] }]
      : [];
  });
}
