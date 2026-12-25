import type { TopicDto, TopicFromApplicationInput } from '@ga-app/shared';
import { createId } from '@paralleldrive/cuid2';
import { fullName } from '../../core/db/users.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { textToHtml } from '../../core/html.js';
import type { AppDeps } from '../../types.js';
import type { Actor } from './mappers.js';
import type { TopicsRepository } from './repository.js';
import type { TopicsService } from './service.js';

type ApplicationFile = NonNullable<
  Awaited<ReturnType<TopicsRepository['findApplication']>>
>['attachments'][number];

/** Turns an approved application into a draft topic, so that members can question the candidate. */
export class PromotionService {
  constructor(
    private readonly repo: TopicsRepository,
    private readonly topics: TopicsService,
    private readonly deps: AppDeps,
  ) {}

  async promote(input: TopicFromApplicationInput, actor: Actor): Promise<TopicDto> {
    const application = await this.repo.findApplication(input.applicationId);
    if (!application) throw notFound('APPLICATION_NOT_FOUND', 'Application not found');
    if (!(await this.mayReadApplication(application.opportunityId, actor))) {
      throw forbidden('FORBIDDEN', 'You do not manage the opportunity of this application');
    }
    if (application.status !== 'APPROVED') {
      throw badRequest('APPLICATION_NOT_APPROVED', 'Only approved applications can become a topic');
    }
    if (application.promotedTopicId) throw alreadyPromoted();

    const { applicant, opportunity } = application;
    const files = await this.copyFiles(
      choosePublicFiles(application.attachments, input.publicFileIds),
    );
    try {
      const topic = await this.topics.create(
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
      if (!(await this.repo.setPromotedTopic(application.id, topic.id))) {
        await this.topics.delete(topic.id, actor);
        throw alreadyPromoted();
      }
      return topic;
    } catch (err) {
      await this.deleteFiles(files);
      throw err;
    }
  }

  /** Managing topics alone is not enough: this makes the files of an applicant public. */
  private async mayReadApplication(opportunityId: string, actor: Actor): Promise<boolean> {
    if (actor.permissions.has('opportunities.manage')) return true;
    const managers = this.deps.prisma.opportunityManager;
    return (await managers.count({ where: { opportunityId, userId: actor.id } })) > 0;
  }

  /** The original stays private; the topic gets its own public copy. */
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
      })),
    );
    return files;
  }

  private async deleteFiles(files: ReadonlyArray<{ id: string; storageKey: string }>) {
    await this.deps.prisma.mediaFile.deleteMany({
      where: { id: { in: files.map((file) => file.id) } },
    });
    await Promise.allSettled(files.map((file) => this.deps.storage.delete(file.storageKey)));
  }
}

/** Stops when a chosen file is not there any more, because then the administrator saw other files. */
function choosePublicFiles(
  files: ApplicationFile[],
  publicFileIds: readonly string[] | undefined,
): ApplicationFile[] {
  if (!publicFileIds) return files;
  const existing = new Set(files.map((file) => file.mediaFileId));
  if (publicFileIds.some((id) => !existing.has(id))) {
    throw badRequest('INVALID_ATTACHMENT', 'A chosen document does not belong to the application');
  }
  return files.filter((file) => publicFileIds.includes(file.mediaFileId));
}

function alreadyPromoted() {
  return conflict('ALREADY_PROMOTED', 'This application was already made into a topic');
}
