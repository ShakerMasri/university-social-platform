BEGIN;
-- Inbox order and per-participant read markers (plan C6). lastMessageAt is
-- the database-clock time of the newest message, written in the same
-- transaction as each message. Each read marker belongs to one participant and
-- is never shown to the other; both go with the conversation row.
ALTER TABLE "DirectConversation"
  ADD COLUMN "lastMessageAt" TIMESTAMPTZ(3),
  ADD COLUMN "firstReadAt" TIMESTAMPTZ(3),
  ADD COLUMN "secondReadAt" TIMESTAMPTZ(3);
-- Existing conversations start read up to their newest message, so the
-- upgrade shows no unread badges. A conversation always gets its first message
-- in the transaction that creates it; createdAt only guards against none.
UPDATE "DirectConversation" AS c
SET "lastMessageAt" = n.newest, "firstReadAt" = n.newest, "secondReadAt" = n.newest
FROM (
  SELECT c2.id, COALESCE(MAX(m."createdAt"), c2."createdAt") AS newest
  FROM "DirectConversation" AS c2
  LEFT JOIN "DirectMessage" AS m ON m."conversationId" = c2.id
  GROUP BY c2.id
) AS n
WHERE n.id = c.id;
ALTER TABLE "DirectConversation" ALTER COLUMN "lastMessageAt" SET NOT NULL;
-- Inbox pages by newest activity per participant; these replace the id-order
-- indexes and still serve every lookup by firstId or secondId.
DROP INDEX "DirectConversation_firstId_id_idx";
DROP INDEX "DirectConversation_secondId_id_idx";
CREATE INDEX "DirectConversation_firstId_lastMessageAt_id_idx" ON "DirectConversation"("firstId", "lastMessageAt" DESC, id DESC);
CREATE INDEX "DirectConversation_secondId_lastMessageAt_id_idx" ON "DirectConversation"("secondId", "lastMessageAt" DESC, id DESC);
COMMIT;
