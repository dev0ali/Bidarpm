-- BEIDAR v1.6.7 Team-Based Project Management Migration (Safe Incremental / Zero Data Loss)

-- 1. ProjectTeam: team belongs to a project, not to the user
CREATE TABLE IF NOT EXISTS "ProjectTeam" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "projectId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "position" INTEGER NOT NULL DEFAULT 0,
  "createdById" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "ProjectTeam_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProjectTeam_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProjectTeam_projectId_name_key" ON "ProjectTeam"("projectId", "name");
CREATE INDEX IF NOT EXISTS "ProjectTeam_projectId_idx" ON "ProjectTeam"("projectId");

-- 2. TeamVisibilityGrant: cross-team visibility, default closed
CREATE TABLE IF NOT EXISTS "TeamVisibilityGrant" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "projectId" TEXT NOT NULL,
  "sourceTeamId" TEXT NOT NULL,
  "targetTeamId" TEXT,
  "targetUserId" TEXT,
  "resourceType" TEXT NOT NULL DEFAULT 'TASK',
  "grantedById" TEXT NOT NULL,
  "grantedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" DATETIME,
  "reason" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "TeamVisibilityGrant_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TeamVisibilityGrant_sourceTeamId_fkey" FOREIGN KEY ("sourceTeamId") REFERENCES "ProjectTeam" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TeamVisibilityGrant_targetTeamId_fkey" FOREIGN KEY ("targetTeamId") REFERENCES "ProjectTeam" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "TeamVisibilityGrant_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "TeamVisibilityGrant_projectId_sourceTeamId_idx" ON "TeamVisibilityGrant"("projectId", "sourceTeamId");
CREATE INDEX IF NOT EXISTS "TeamVisibilityGrant_targetUserId_idx" ON "TeamVisibilityGrant"("targetUserId");

-- 3. ProjectMember: main team inside this project
ALTER TABLE "ProjectMember" ADD COLUMN "teamId" TEXT;

-- 4. Task: owning team is captured at creation time
ALTER TABLE "Task" ADD COLUMN "owningTeamId" TEXT;
CREATE INDEX IF NOT EXISTS "Task_owningTeamId_idx" ON "Task"("owningTeamId");

-- 5. ActivityLog: actor team at the time of the event
ALTER TABLE "ActivityLog" ADD COLUMN "teamId" TEXT NOT NULL DEFAULT '';

-- 6. Idea (request center): source/target team and visibility scope
ALTER TABLE "Idea" ADD COLUMN "sourceTeamId" TEXT;
ALTER TABLE "Idea" ADD COLUMN "targetTeamId" TEXT;
ALTER TABLE "Idea" ADD COLUMN "visibilityScope" TEXT NOT NULL DEFAULT 'PROJECT';

-- 7. Backfill: one default team per project, members and tasks attached to it
INSERT INTO "ProjectTeam" ("id", "projectId", "name", "description", "isActive", "position", "createdAt", "updatedAt")
SELECT
  'pt_default_' || p."id",
  p."id",
  'تیم توسعه',
  'تیم پیش‌فرض پروژه (ایجادشده در ارتقای ۱.۶.۷)',
  1,
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Project" p
WHERE NOT EXISTS (
  SELECT 1 FROM "ProjectTeam" t WHERE t."projectId" = p."id"
);

UPDATE "ProjectMember"
SET "teamId" = (
  SELECT t."id" FROM "ProjectTeam" t
  WHERE t."projectId" = "ProjectMember"."projectId"
  ORDER BY t."position" ASC, t."createdAt" ASC
  LIMIT 1
)
WHERE "teamId" IS NULL;

UPDATE "Task"
SET "owningTeamId" = (
  SELECT t."id" FROM "ProjectTeam" t
  WHERE t."projectId" = "Task"."projectId"
  ORDER BY t."position" ASC, t."createdAt" ASC
  LIMIT 1
)
WHERE "owningTeamId" IS NULL;

UPDATE "Idea"
SET "sourceTeamId" = (
  SELECT m."teamId" FROM "ProjectMember" m
  WHERE m."projectId" = "Idea"."projectId" AND m."userId" = "Idea"."createdById"
  LIMIT 1
)
WHERE "sourceTeamId" IS NULL;
