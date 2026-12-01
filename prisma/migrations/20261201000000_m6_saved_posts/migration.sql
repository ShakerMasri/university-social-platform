BEGIN;
-- Posts a user saved (plan C3). Private to that user; rows go with the user or
-- the post (cascade). Rows stay while the user cannot read the post and are
-- hidden by the application until access returns (decision 11).
CREATE TABLE "SavedPost" (
  "userId" UUID NOT NULL, "postId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SavedPost_pkey" PRIMARY KEY ("userId", "postId"),
  CONSTRAINT "SavedPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "SavedPost_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"(id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX "SavedPost_userId_createdAt_postId_idx" ON "SavedPost"("userId", "createdAt" DESC, "postId" DESC);
CREATE INDEX "SavedPost_postId_idx" ON "SavedPost"("postId");
COMMIT;
