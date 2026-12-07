BEGIN;
-- Retry key for creating a community (Stage 8, owner decision A3): a retried
-- create after a lost response returns the first community instead of a
-- second one. Additive only: a new nullable column, its format check and a
-- unique index. Existing communities keep NULL and no row is rewritten.
-- The key is a SHA-256 hex digest of the creator and the client's key, the
-- same format as "Post"."submissionKey"; it is never returned by the API.
ALTER TABLE "Community" ADD COLUMN "submissionKey" VARCHAR(64);
ALTER TABLE "Community" ADD CONSTRAINT "Community_submission_policy"
  CHECK ("submissionKey" IS NULL OR "submissionKey" ~ '^[0-9a-f]{64}$');
CREATE UNIQUE INDEX "Community_submissionKey_key" ON "Community"("submissionKey");
COMMIT;
