import type {
  LegalDocumentDto,
  LegalDocumentSummaryDto,
  SaveLegalDocumentInput,
} from '@ga-app/shared';
import { badRequest, notFound } from '../../core/errors.js';
import { sanitizeRichText } from '../../core/html.js';
import type { LegalDocument } from '../../generated/prisma/client.js';
import type { LegalRepository } from './repository.js';

const toSummary = (row: LegalDocument): LegalDocumentSummaryDto => ({
  id: row.id,
  title: row.title,
  url: row.url,
  isPublished: row.isPublished,
  updatedAt: row.updatedAt.toISOString(),
});

const toDocument = (row: LegalDocument): LegalDocumentDto => ({
  ...toSummary(row),
  content: row.content,
});

/** Whether HTML shows anything: an empty paragraph does not. */
const hasContent = (html: string) =>
  html.includes('<img') || html.replace(/<[^>]*>|&nbsp;/g, '').trim() !== '';

export class LegalService {
  constructor(private readonly repo: LegalRepository) {}

  async list(seesDrafts: boolean): Promise<LegalDocumentSummaryDto[]> {
    return (await this.repo.list(seesDrafts)).map(toSummary);
  }

  async view(id: string, seesDrafts: boolean): Promise<LegalDocumentDto> {
    const row = await this.repo.find(id);
    if (!row || !(row.isPublished || seesDrafts)) {
      throw notFound('LEGAL_DOCUMENT_NOT_FOUND', 'Document not found');
    }
    return toDocument(row);
  }

  async create(input: SaveLegalDocumentInput): Promise<LegalDocumentDto> {
    return toDocument(await this.repo.create(cleaned(input)));
  }

  async update(id: string, input: SaveLegalDocumentInput): Promise<LegalDocumentDto> {
    return toDocument(await this.repo.update(id, cleaned(input)));
  }

  delete(id: string): Promise<void> {
    return this.repo.delete(id);
  }

  async swap(id: string, otherId: string): Promise<LegalDocumentSummaryDto[]> {
    if (id === otherId) {
      throw badRequest('SAME_LEGAL_DOCUMENT', 'A document cannot swap places with itself');
    }
    if (!(await this.repo.swap(id, otherId))) {
      throw notFound('LEGAL_DOCUMENT_NOT_FOUND', 'Document not found');
    }
    return this.list(true);
  }
}

function cleaned(input: SaveLegalDocumentInput): SaveLegalDocumentInput {
  const content = input.url ? '' : sanitizeRichText(input.content);
  if (input.isPublished && !input.url && !hasContent(content)) {
    throw badRequest('LEGAL_DOCUMENT_EMPTY', 'Add a text or a web address before publishing');
  }
  return { ...input, content };
}
