import type { TopicDto, TopicFromApplicationInput } from '@ga-app/shared';
import { createId } from '@paralleldrive/cuid2';
import { actorKindOf } from '../../core/activity/index.js';
import { mayBecomePublic, parseExpectedAttachments } from '../../core/application-documents.js';
import { fullName } from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { deleteFiles } from '../../core/files.js';
import { textToHtml } from '../../core/html.js';
import { notifyApplicant } from '../../core/mail/application-reviewed.js';
import type { CurrentUser } from '../../core/permissions/effective.js';
import type { AppDeps } from '../../types.js';
import type { Actor } from './mappers.js';
import type { TopicsRepository } from './repository.js';
import type { TopicsService } from './service.js';

type Application = NonNullable<Awaited<ReturnType<TopicsRepository['findApplication']>>>;
type ApplicationFile = Application['attachments'][number];

type Promoter = Actor & Pick<CurrentUser, 'isAdmin'>;

/** Turns an application into a draft topic, so that members can question the candidate. */
export class PromotionService {
  constructor(
    private readonly repo: TopicsRepository,
    private readonly topics: TopicsService,
    private readonly deps: AppDeps,
  ) {}

  async promote(input: TopicFromApplicationInput, actor: Promoter): Promise<TopicDto> {
    const application = await this.repo.findApplication(input.applicationId);
    if (!application) throw notFound('APPLICATION_NOT_FOUND', 'Application not found');
    if (!(await this.mayReadApplication(application.opportunityId, actor))) {
      throw forbidden('FORBIDDEN', 'You do not manage the opportunity of this application');
    }
    const approval = application.status === 'PENDING' ? input.approval : undefined;
    if (application.status !== 'APPROVED' && !approval) {
      throw badRequest('APPLICATION_NOT_APPROVED', 'Only approved applications can become a topic');
    }
    if (application.promotedTopicId) throw alreadyPromoted();

    const { applicant, opportunity } = application;
    const files = await this.copyFiles(choosePublicFiles(application, input.publicFileIds));
    let topic: TopicDto;
    try {
      topic = await this.topics.create(
        {
          type: 'STANDARD',
          name: `${opportunity.name} - ${fullName(applicant) || applicant.id}`.slice(0, 200),
          content: textToHtml(application.motivation),
          categoryId: input.categoryId,
          eventId: input.eventId,
          publishedSince: null,
          willOpenAt: null,
          willCloseAt: null,
          acceptAnswersUntil: null,
          shouldBeLiveAt: null,
          rolesAbleToInteract: [],
          mustBeSigned: true,
          appreciations: false,
          subjects: [{ type: 'USER', userId: applicant.id, name: '', email: null }],
          attachments: files.map(({ id, label }) => ({ mediaFileId: id, label })),
        },
        actor,
      );
      const isLinked = await this.repo.setPromotedTopic(
        application,
        topic.id,
        approval ? { ...approval, reviewedByUserId: actor.id } : null,
      );
      if (!isLinked) {
        await this.topics.delete(topic.id, actor);
        throw approval ? applicationChanged() : alreadyPromoted();
      }
    } catch (err) {
      await deleteFiles(
        this.deps,
        files.map((file) => file.id),
      );
      throw err;
    }
    // Last, so that nobody hears about a topic that could not be made
    if (approval) await this.announceApproval(application, approval, actor);
    return topic;
  }

  private async announceApproval(
    { id, applicant, opportunity }: Application,
    { reviewMessage }: { reviewMessage: string },
    actor: Promoter,
  ): Promise<void> {
    // The route itself only logs the new topic
    await this.deps.activity.record({
      action: 'opportunities.applicationApproved',
      actorKind: actorKindOf(actor, true),
      actorId: actor.id,
      targetId: id,
      details: {
        label: opportunity.name,
        people: [applicant.id],
        changes: [{ field: 'status', from: 'PENDING', to: 'APPROVED' }],
      },
    });
    await notifyApplicant(this.deps, {
      applicantId: applicant.id,
      opportunity,
      decision: 'APPROVED',
      message: reviewMessage,
    });
  }

  /** Managing topics alone is not enough: this makes the files of an applicant public. */
  private async mayReadApplication(opportunityId: string, actor: Actor): Promise<boolean> {
    if (actor.permissions.has('opportunities.manage')) return true;
    const managers = this.deps.prisma.opportunityManager;
    return (await managers.count({ where: { opportunityId, userId: actor.id } })) > 0;
  }

  /** The original stays private. The topic gets a public copy, which disappears with the original. */
  private async copyFiles(attachments: ApplicationFile[]) {
    const files = attachments.map(({ expectedAttachmentName, mediaFile }) => {
      const id = createId();
      return {
        id,
        label: expectedAttachmentName,
        source: mediaFile,
        storageKey: `attachments/public/${id}.${mediaFile.extension}`,
      };
    });
    for (const { source, storageKey } of files) {
      await this.deps.storage.put(
        storageKey,
        await this.deps.storage.getBuffer(source.storageKey),
        {
          contentType: source.mimeType,
        },
      );
    }
    await this.repo.createMediaFiles(
      files.map(({ id, source, storageKey }) => ({
        id,
        storageKey,
        kind: 'PUBLIC_ATTACHMENT',
        originalName: source.originalName,
        mimeType: source.mimeType,
        extension: source.extension,
        sizeBytes: source.sizeBytes,
        ownerUserId: source.ownerUserId,
        copyOfId: source.id,
      })),
    );
    return files;
  }
}

/** Stops when a chosen file is not there any more, because then the administrator saw other files. */
function choosePublicFiles(
  { attachments: files, opportunity }: Application,
  publicFileIds: readonly string[],
): ApplicationFile[] {
  const existing = new Set(files.map((file) => file.mediaFileId));
  if (publicFileIds.some((id) => !existing.has(id))) {
    throw badRequest('INVALID_ATTACHMENT', 'A chosen document does not belong to the application');
  }
  const chosen = files.filter((file) => publicFileIds.includes(file.mediaFileId));
  const expected = parseExpectedAttachments(opportunity.expectedAttachments);
  const isPrivate = chosen.filter((file) => !mayBecomePublic(file, expected));
  if (isPrivate.length > 0) {
    const names = isPrivate.map((file) => file.expectedAttachmentName).join(', ');
    throw badRequest('PRIVATE_DOCUMENT', `These documents are private: ${names}`);
  }
  return chosen;
}

function applicationChanged() {
  return conflict('APPLICATION_CHANGED', 'Somebody else changed this application in the meantime');
}

function alreadyPromoted() {
  return conflict('ALREADY_PROMOTED', 'This application was already made into a topic');
}
