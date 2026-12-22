import {
  type ApplicationDto,
  type CreateApplicationInput,
  isEntityClosed,
  isEntityDraft,
  type UpdateApplicationInput,
} from '@ga-app/shared';
import { iso } from '../../core/dates.js';
import { fullName, toUserSummary } from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { queueEmails, webUrl } from '../../core/mail/notifications.js';
import type { SheetSpec } from '../../core/spreadsheet.js';
import type { AppDeps } from '../../types.js';
import type {
  ApplicationFiles,
  ApplicationRow,
  OpportunitiesRepository,
  OpportunityRow,
} from './repository.js';
import {
  type Actor,
  canManage,
  type OpportunitiesService,
  parseExpectedAttachments,
} from './service.js';

function toApplicationDto(row: ApplicationRow, actor: Actor, isManager: boolean): ApplicationDto {
  return {
    id: row.id,
    opportunityId: row.opportunityId,
    applicant: toUserSummary(row.applicant),
    motivation: row.motivation,
    status: row.status,
    approvedAt: iso(row.approvedAt),
    rejectedAt: iso(row.rejectedAt),
    reviewMessage: row.reviewMessage,
    promotedTopicId: isManager ? row.promotedTopicId : null,
    attachments: row.attachments.map((attachment) => ({
      expectedAttachmentName: attachment.expectedAttachmentName,
      mediaFileId: attachment.mediaFileId,
      originalName: attachment.mediaFile.originalName,
      url: `/api/v1/media/attachments/${attachment.mediaFileId}`,
    })),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    isOwn: row.userId === actor.id,
  };
}

export class ApplicationsService {
  constructor(
    private readonly repo: OpportunitiesRepository,
    private readonly opportunities: OpportunitiesService,
    private readonly deps: AppDeps,
  ) {}

  /** Managers see every application, everybody else only their own. */
  async list(opportunityId: string, actor: Actor): Promise<ApplicationDto[]> {
    const opportunity = await this.opportunities.requireVisible(opportunityId, actor);
    const isManager = canManage(opportunity, actor);
    const rows = await this.repo.listApplications({
      opportunityId,
      ...(isManager ? {} : { userId: actor.id }),
    });
    return rows.map((row) => toApplicationDto(row, actor, isManager));
  }

  async create(
    opportunityId: string,
    input: CreateApplicationInput,
    actor: Actor,
  ): Promise<ApplicationDto> {
    const opportunity = await this.opportunities.requireVisible(opportunityId, actor);
    assertOpen(opportunity);
    await this.assertFiles(opportunity, input.attachments, actor);
    const row = await this.repo.createApplication({
      opportunityId,
      userId: actor.id,
      motivation: input.motivation,
      files: input.attachments,
    });
    if (!row) throw conflict('ALREADY_APPLIED', 'You already applied for this opportunity');
    return toApplicationDto(row, actor, canManage(opportunity, actor));
  }

  /** Only a rejected application can change, which hands it in again. */
  async resubmit(
    opportunityId: string,
    id: string,
    input: UpdateApplicationInput,
    actor: Actor,
  ): Promise<ApplicationDto> {
    const { opportunity, application } = await this.requireOwn(opportunityId, id, actor);
    assertOpen(opportunity);
    const files: ApplicationFiles[] = input.attachments ?? application.attachments;
    await this.assertFiles(opportunity, files, actor);
    if (!(await this.repo.resubmitApplication(id, input.motivation, input.attachments))) {
      throw forbidden(
        'APPLICATION_NOT_EDITABLE',
        'An application can only be changed after it was rejected',
      );
    }
    const updated = await this.requireOwn(opportunityId, id, actor);
    return toApplicationDto(updated.application, actor, canManage(opportunity, actor));
  }

  async withdraw(opportunityId: string, id: string, actor: Actor): Promise<void> {
    const { opportunity } = await this.requireOwn(opportunityId, id, actor);
    assertOpen(opportunity);
    if (!(await this.repo.deleteApplication(id))) {
      throw forbidden('APPLICATION_APPROVED', 'An approved application cannot be withdrawn');
    }
  }

  async review(
    opportunityId: string,
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewMessage: string,
    actor: Actor,
  ): Promise<ApplicationDto> {
    const opportunity = await this.opportunities.requireVisible(opportunityId, actor);
    const application = await this.requireApplication(opportunityId, id);
    const now = new Date();
    const reviewed = await this.repo.reviewApplication(id, {
      status: decision,
      approvedAt: decision === 'APPROVED' ? now : null,
      rejectedAt: decision === 'REJECTED' ? now : null,
      reviewMessage: reviewMessage || null,
      reviewedByUserId: actor.id,
    });
    if (!reviewed) {
      throw conflict('ALREADY_PROMOTED', 'This application was already made into a topic');
    }
    await this.notifyApplicant(opportunity, application, decision, reviewMessage);
    return toApplicationDto(await this.requireApplication(opportunityId, id), actor, true);
  }

  async exportSheets(opportunityId: string): Promise<SheetSpec[]> {
    const rows = await this.repo.listApplications({ opportunityId });
    return [
      {
        name: 'Applications',
        header: [
          'Applied at',
          'Username',
          'Name',
          'Section',
          'Country',
          'Status',
          'Motivation',
          'Review message',
          'Files',
        ],
        rows: rows.map((row) => [
          row.createdAt,
          row.userId,
          fullName(row.applicant),
          row.applicant.section,
          row.applicant.country,
          row.status,
          row.motivation,
          row.reviewMessage,
          row.attachments
            .map((file) => webUrl(this.deps, `/api/v1/media/attachments/${file.mediaFileId}`))
            .join('\n'),
        ]),
      },
    ];
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private async requireApplication(opportunityId: string, id: string): Promise<ApplicationRow> {
    const application = await this.repo.findApplication(opportunityId, id);
    if (!application) throw notFound('APPLICATION_NOT_FOUND', 'Application not found');
    return application;
  }

  private async requireOwn(opportunityId: string, id: string, actor: Actor) {
    const opportunity = await this.opportunities.requireVisible(opportunityId, actor);
    const application = await this.requireApplication(opportunityId, id);
    if (application.userId !== actor.id) {
      throw canManage(opportunity, actor)
        ? forbidden('FORBIDDEN', 'Only the applicant can change an application')
        : notFound('APPLICATION_NOT_FOUND', 'Application not found');
    }
    return { opportunity, application };
  }

  private async assertFiles(
    opportunity: OpportunityRow,
    files: readonly ApplicationFiles[],
    actor: Actor,
  ): Promise<void> {
    const provided = new Set(files.map((file) => file.expectedAttachmentName));
    const missing = parseExpectedAttachments(opportunity).filter(
      ({ name, required }) => required && !provided.has(name),
    );
    if (missing.length > 0) {
      const names = missing.map(({ name }) => name).join(', ');
      throw badRequest('MISSING_ATTACHMENTS', `Add the required documents: ${names}`);
    }
    // Managers can download what is attached, so nobody may attach somebody else's file.
    const ids = [...new Set(files.map((file) => file.mediaFileId))];
    if ((await this.repo.countOwnPrivateFiles(ids, actor.id)) !== ids.length) {
      throw badRequest('INVALID_ATTACHMENT', 'Upload every document yourself, as a private file');
    }
  }

  private async notifyApplicant(
    opportunity: OpportunityRow,
    application: ApplicationRow,
    decision: 'APPROVED' | 'REJECTED',
    message: string,
  ): Promise<void> {
    const applicant = await this.repo.findContact(application.userId);
    if (!applicant?.email) return;
    await queueEmails(this.deps, [
      {
        to: applicant.email,
        templateKey:
          decision === 'APPROVED' ? 'notify-application-approved' : 'notify-application-rejected',
        locale: await this.repo.getDefaultLocale(),
        variables: {
          user: applicant.firstName,
          title: opportunity.name,
          message: message || '-',
          url: webUrl(this.deps, `/opportunities/${opportunity.id}`),
        },
      },
    ]);
  }
}

function assertOpen(opportunity: OpportunityRow): void {
  if (isEntityDraft(opportunity) || isEntityClosed(opportunity)) {
    throw forbidden('OPPORTUNITY_CLOSED', 'This opportunity is closed');
  }
}
