-- Add nextDocumentNumber counter to User (per-user sequence for Document.documentNumber)
ALTER TABLE "User" ADD COLUMN "nextDocumentNumber" INTEGER NOT NULL DEFAULT 1;

-- Add documentNumber to Document as nullable first, so existing rows can be backfilled
ALTER TABLE "Document" ADD COLUMN "documentNumber" INTEGER;

-- Backfill: assign sequential numbers per user, ordered by creation date, so
-- existing documents get a stable, non-conflicting number.
WITH numbered AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY "createdAt" ASC) AS rn
  FROM "Document"
)
UPDATE "Document" d
SET "documentNumber" = numbered.rn
FROM numbered
WHERE d."id" = numbered."id";

-- Now that every row has a value, enforce NOT NULL
ALTER TABLE "Document" ALTER COLUMN "documentNumber" SET NOT NULL;

-- Advance each user's counter past whatever was just backfilled, so the next
-- document created continues the sequence instead of colliding with it.
UPDATE "User" u
SET "nextDocumentNumber" = COALESCE(
  (SELECT MAX(d."documentNumber") + 1 FROM "Document" d WHERE d."userId" = u."id"),
  1
);

-- Enforce uniqueness of the (userId, documentNumber) pair going forward
CREATE UNIQUE INDEX "Document_userId_documentNumber_key" ON "Document"("userId", "documentNumber");
