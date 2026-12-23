import {
  type CreateDraftInput,
  DRAFT_TTL_DAYS,
  type DraftDto,
  type UpdateDraftInput,
} from '@ga-app/shared';
import { notFound } from '../../core/errors.js';
import { type Actor, toDraftDto } from './mappers.js';
import type { TopicsRepository } from './repository.js';
import type { TopicsService } from './service.js';

/** Unfinished questions and answers. Only their author can see that they exist. */
export class DraftsService {
  constructor(
    private readonly repo: TopicsRepository,
    private readonly topics: TopicsService,
  ) {}

  private expiresAt(): Date {
    return new Date(Date.now() + DRAFT_TTL_DAYS * 24 * 60 * 60 * 1000);
  }

  private async requireOwn(id: string, actor: Actor) {
    const draft = await this.repo.findDraft(id, actor.id);
    if (!draft) throw notFound('DRAFT_NOT_FOUND', 'Draft not found');
    return draft;
  }

  async list(topicId: string | null, actor: Actor): Promise<DraftDto[]> {
    return (await this.repo.listDrafts(actor.id, topicId, new Date())).map(toDraftDto);
  }

  async get(id: string, actor: Actor): Promise<DraftDto> {
    return toDraftDto(await this.requireOwn(id, actor));
  }

  async create(input: CreateDraftInput, actor: Actor): Promise<DraftDto> {
    const topicId =
      input.type === 'QUESTION' ? input.refId : await this.repo.findQuestionTopicId(input.refId);
    if (!topicId) throw notFound('QUESTION_NOT_FOUND', 'Question not found');
    await this.topics.requireVisible(topicId, actor);
    return toDraftDto(
      await this.repo.createDraft({ ...input, userId: actor.id, expiresAt: this.expiresAt() }),
    );
  }

  async update(id: string, input: UpdateDraftInput, actor: Actor): Promise<DraftDto> {
    await this.requireOwn(id, actor);
    return toDraftDto(await this.repo.updateDraft(id, { ...input, expiresAt: this.expiresAt() }));
  }

  async delete(id: string, actor: Actor): Promise<void> {
    await this.requireOwn(id, actor);
    await this.repo.deleteDraft(id);
  }
}
