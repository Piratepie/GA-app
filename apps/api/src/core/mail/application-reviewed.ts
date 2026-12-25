import type { AppDeps } from '../../types.js';
import { queueEmails, webUrl } from './notifications.js';

interface ReviewedApplication {
  applicantId: string;
  opportunity: { id: string; name: string };
  decision: 'APPROVED' | 'REJECTED';
  message: string;
}

/** Tells the applicant what was decided. A problem is logged, because the decision itself is made. */
export async function notifyApplicant(deps: AppDeps, reviewed: ReviewedApplication): Promise<void> {
  try {
    await sendDecision(deps, reviewed);
  } catch (err) {
    deps.logger.error({ err }, 'Could not tell an applicant what was decided');
  }
}

async function sendDecision(
  deps: AppDeps,
  { applicantId, opportunity, decision, message }: ReviewedApplication,
): Promise<void> {
  const [applicant, config] = await Promise.all([
    deps.prisma.user.findUnique({
      where: { id: applicantId },
      select: { email: true, firstName: true },
    }),
    deps.prisma.appConfiguration.findUnique({
      where: { id: 1 },
      select: { defaultLanguage: true },
    }),
  ]);
  if (!applicant?.email) return;
  await queueEmails(deps, [
    {
      to: applicant.email,
      templateKey:
        decision === 'APPROVED' ? 'notify-application-approved' : 'notify-application-rejected',
      locale: config?.defaultLanguage ?? 'en',
      variables: {
        user: applicant.firstName,
        title: opportunity.name,
        message: message || '-',
        url: webUrl(deps, `/opportunities/${opportunity.id}`),
      },
    },
  ]);
}
