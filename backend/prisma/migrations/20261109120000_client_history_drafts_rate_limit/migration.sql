-- Document.clientId: real column for the client a document was generated for
-- (previously only inside the JSON "content").
ALTER TABLE "Document" ADD COLUMN "clientId" TEXT;

-- Backfill from content.clientId, only where that client still exists and
-- belongs to the same user (anything else stays NULL).
UPDATE "Document" d
SET "clientId" = c."id"
FROM "Client" c
WHERE d."content"->>'clientId' = c."id"
  AND c."userId" = d."userId";

CREATE INDEX "Document_userId_clientId_idx" ON "Document"("userId", "clientId");

ALTER TABLE "Document" ADD CONSTRAINT "Document_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- DocumentDraft: one in-progress Generator draft per user.
CREATE TABLE "DocumentDraft" (
    "userId" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentDraft_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "DocumentDraft" ADD CONSTRAINT "DocumentDraft_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RateLimit: fixed-window counters (login/register).
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);
