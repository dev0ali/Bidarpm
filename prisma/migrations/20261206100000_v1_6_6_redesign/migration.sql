-- BEIDAR v1.6.6 Redesign Migration (Safe Incremental / Zero Data Loss)

-- 1. Project: separate phase from status, preserve legacy PLANNING as phase=PLANNING + status=ACTIVE
ALTER TABLE "Project" ADD COLUMN "phase" TEXT NOT NULL DEFAULT 'DEVELOPMENT';

UPDATE "Project"
SET "phase" = 'PLANNING', "status" = 'ACTIVE'
WHERE "status" = 'PLANNING';

UPDATE "Project"
SET "phase" = 'CLOSED'
WHERE "status" = 'COMPLETED';

-- 2. Task: canonical v1.6.6 task workflow statuses
UPDATE "Task"
SET "status" = CASE "status"
  WHEN 'TODO' THEN 'NOT_STARTED'
  WHEN 'NEEDS_CHANGES' THEN 'CHANGES_REQUESTED'
  WHEN 'REVIEW' THEN 'IN_REVIEW'
  WHEN 'WAITING_FOR_INPUT' THEN 'WAITING_FOR_DATA'
  WHEN 'DONE' THEN 'COMPLETED'
  WHEN 'CANCELED' THEN 'CANCELLED'
  ELSE "status"
END;

-- 3. Milestone: owner and optional supervisor approval
ALTER TABLE "Milestone" ADD COLUMN "ownerId" TEXT REFERENCES "User"("id") ON DELETE SET NULL;
ALTER TABLE "Milestone" ADD COLUMN "requiresApproval" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Milestone" ADD COLUMN "approvedAt" DATETIME;
ALTER TABLE "Milestone" ADD COLUMN "approvedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL;

-- 4. Document: remove single-doc-per-type unique constraint and add versioned library metadata
DROP INDEX IF EXISTS "Document_projectId_type_key";

ALTER TABLE "Document" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'PRD';
ALTER TABLE "Document" ADD COLUMN "description" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Document" ADD COLUMN "currentVersionNumber" TEXT NOT NULL DEFAULT '1.0';
ALTER TABLE "Document" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'CURRENT';
ALTER TABLE "Document" ADD COLUMN "createdById" TEXT REFERENCES "User"("id") ON DELETE SET NULL;
ALTER TABLE "Document" ADD COLUMN "updatedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL;
ALTER TABLE "Document" ADD COLUMN "isUploaded" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Document"
SET "category" = CASE "type"
  WHEN 'BLUEPRINT' THEN 'PRODUCT'
  WHEN 'CODE_STRUCTURE' THEN 'TECHNICAL'
  WHEN 'PRODUCT' THEN 'PRODUCT'
  WHEN 'TECHNICAL' THEN 'TECHNICAL'
  ELSE 'PRD'
END,
"type" = CASE "type"
  WHEN 'BLUEPRINT' THEN 'PRODUCT'
  WHEN 'CODE_STRUCTURE' THEN 'TECHNICAL'
  ELSE "type"
END;

CREATE INDEX IF NOT EXISTS "Document_projectId_category_idx" ON "Document"("projectId", "category");
CREATE INDEX IF NOT EXISTS "Document_projectId_type_idx" ON "Document"("projectId", "type");

-- 5. DocumentVersion: version numbering, changelog summary, file attachment link, and active flag
ALTER TABLE "DocumentVersion" ADD COLUMN "versionNumber" TEXT NOT NULL DEFAULT '1.0';
ALTER TABLE "DocumentVersion" ADD COLUMN "changeSummary" TEXT NOT NULL DEFAULT '';
ALTER TABLE "DocumentVersion" ADD COLUMN "fileAttachmentId" TEXT REFERENCES "FileAttachment"("id") ON DELETE SET NULL;
ALTER TABLE "DocumentVersion" ADD COLUMN "isCurrent" BOOLEAN NOT NULL DEFAULT true;

-- Backfill baseline 1.0 version for existing documents without DocumentVersion rows
INSERT INTO "DocumentVersion" (
  "id",
  "documentId",
  "title",
  "content",
  "createdByUserId",
  "versionNumber",
  "changeSummary",
  "isCurrent",
  "createdAt"
)
SELECT
  'dv_init_' || d."id",
  d."id",
  d."title",
  d."content",
  p."ownerId",
  d."currentVersionNumber",
  'نسخه اولیه سند',
  true,
  d."updatedAt"
FROM "Document" d
JOIN "Project" p ON p."id" = d."projectId"
WHERE NOT EXISTS (
  SELECT 1 FROM "DocumentVersion" dv WHERE dv."documentId" = d."id"
);

-- 6. TaskMention: @mention tracking in task description / comments
CREATE TABLE "TaskMention" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "taskId" TEXT NOT NULL,
  "mentionedUserId" TEXT NOT NULL,
  "context" TEXT NOT NULL DEFAULT 'TASK',
  "createdById" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskMention_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TaskMention_mentionedUserId_fkey" FOREIGN KEY ("mentionedUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TaskMention_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "TaskMention_taskId_idx" ON "TaskMention"("taskId");
CREATE INDEX "TaskMention_mentionedUserId_idx" ON "TaskMention"("mentionedUserId");

-- 7. Normalize any legacy ProjectMember roles safely
UPDATE "ProjectMember"
SET "role" = CASE "role"
  WHEN 'OWNER' THEN 'PROJECT_MANAGER'
  WHEN 'DEVELOPER' THEN 'EXECUTOR'
  WHEN 'PRODUCT_MANAGER' THEN 'EXECUTOR'
  WHEN 'STAKEHOLDER' THEN 'OBSERVER'
  WHEN 'CLIENT' THEN 'OBSERVER'
  WHEN 'VIEWER' THEN 'PENDING'
  ELSE "role"
END
WHERE "role" IN ('OWNER', 'DEVELOPER', 'PRODUCT_MANAGER', 'STAKEHOLDER', 'CLIENT', 'VIEWER');
