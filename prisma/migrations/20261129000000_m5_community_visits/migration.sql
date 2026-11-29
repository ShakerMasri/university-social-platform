BEGIN;
-- When a current member last opened a community; used only for that member's
-- own "N new" counts. Rows go with the user or the community (cascade) and are
-- deleted by the application when the membership ends.
CREATE TABLE "CommunityVisit" (
  "userId" UUID NOT NULL, "communityId" UUID NOT NULL,
  "lastViewedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "CommunityVisit_pkey" PRIMARY KEY ("userId", "communityId"),
  CONSTRAINT "CommunityVisit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "CommunityVisit_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"(id) ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX "CommunityVisit_communityId_idx" ON "CommunityVisit"("communityId");
COMMIT;
