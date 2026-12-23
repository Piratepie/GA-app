-- Privacy policy, data protection information and other legal texts that everybody can read.
CREATE TABLE "legal_documents" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "url" TEXT,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legal_documents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "legal_documents_sort_order_idx" ON "legal_documents"("sort_order" ASC);

-- Two empty drafts to fill in. Only administrators see them until they are published.
INSERT INTO "legal_documents" ("id", "title", "sort_order") VALUES
    ('privacy-policy', 'Privacy policy', 1),
    ('data-protection', 'Data protection (GDPR)', 2);
