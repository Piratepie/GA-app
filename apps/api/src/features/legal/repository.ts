import type { SaveLegalDocumentInput } from '@ga-app/shared';
import type { LegalDocument, PrismaClient } from '../../generated/prisma/client.js';

const ORDER = [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as const;

export class LegalRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(withDrafts: boolean): Promise<LegalDocument[]> {
    return this.prisma.legalDocument.findMany({
      where: withDrafts ? {} : { isPublished: true },
      orderBy: [...ORDER],
    });
  }

  find(id: string): Promise<LegalDocument | null> {
    return this.prisma.legalDocument.findUnique({ where: { id } });
  }

  async create(input: SaveLegalDocumentInput): Promise<LegalDocument> {
    const last = await this.prisma.legalDocument.aggregate({ _max: { sortOrder: true } });
    return this.prisma.legalDocument.create({
      data: { ...input, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    });
  }

  update(id: string, input: SaveLegalDocumentInput): Promise<LegalDocument> {
    return this.prisma.legalDocument.update({
      where: { id },
      data: { ...input, updatedAt: new Date() },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.legalDocument.delete({ where: { id } });
  }

  /** Returns false when one of the two does not exist (any more). */
  async swap(id: string, otherId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Two administrators reordering at once would otherwise overwrite each other
      await tx.$queryRaw`SELECT id FROM legal_documents ORDER BY id FOR UPDATE`;
      const documents = await tx.legalDocument.findMany({ orderBy: [...ORDER] });
      const from = documents.findIndex((document) => document.id === id);
      const to = documents.findIndex((document) => document.id === otherId);
      const [a, b] = [documents[from], documents[to]];
      if (!a || !b) return false;
      documents[from] = b;
      documents[to] = a;
      for (const [index, document] of documents.entries()) {
        await tx.legalDocument.update({
          where: { id: document.id },
          data: { sortOrder: index + 1 },
        });
      }
      return true;
    });
  }
}
