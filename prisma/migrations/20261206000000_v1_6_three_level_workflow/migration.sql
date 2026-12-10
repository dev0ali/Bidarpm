-- v1.6: سه سطح پروژه، گردش کار بررسی ناظر، تاریخچهٔ چک‌لیست و تعلیق پروژه
-- افزایشی؛ هیچ جدول/ستون موجود حذف نمی‌شود.

ALTER TABLE "User" ADD COLUMN "uiPrefsJson" TEXT NOT NULL DEFAULT '{}';

ALTER TABLE "Project" ADD COLUMN "reviewRequired" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Project" ADD COLUMN "pmCanManageExecutors" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Project" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'Asia/Tehran';
ALTER TABLE "Project" ADD COLUMN "suspendedAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "suspendedById" TEXT;
ALTER TABLE "Project" ADD COLUMN "suspensionReason" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Project" ADD COLUMN "resumeNote" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Project" ADD COLUMN "resumedAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "resumedById" TEXT;

ALTER TABLE "Task" ADD COLUMN "requesterId" TEXT;

ALTER TABLE "ActivityLog" ADD COLUMN "actorName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "actorJobTitle" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "actorProjectRole" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "entityType" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "entityId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "detail" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "reason" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "beforeJson" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "afterJson" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ActivityLog" ADD COLUMN "reviewRoundId" TEXT NOT NULL DEFAULT '';

ALTER TABLE "Notification" ADD COLUMN "dedupeKey" TEXT NOT NULL DEFAULT '';
CREATE INDEX "Notification_dedupeKey_idx" ON "Notification"("dedupeKey");

-- نگاشت کنترل‌شدهٔ نقش‌های قدیمی به سه سطح (فقط برای دادهٔ دمو موجود؛ گزارش در scripts/report-role-mapping.ts)
UPDATE "ProjectMember" SET "role" = 'PROJECT_MANAGER' WHERE "role" IN ('OWNER', 'PROJECT_MANAGER');
UPDATE "ProjectMember" SET "role" = 'EXECUTOR' WHERE "role" IN ('DEVELOPER', 'PRODUCT_MANAGER');
UPDATE "ProjectMember" SET "role" = 'OBSERVER' WHERE "role" = 'STAKEHOLDER';
UPDATE "ProjectMember" SET "role" = 'PENDING' WHERE "role" = 'VIEWER';

CREATE TABLE "TaskReview" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reviewerId" TEXT,
    "reviewerName" TEXT NOT NULL DEFAULT '',
    "reviewerJobTitle" TEXT NOT NULL DEFAULT '',
    "reviewerProjectRole" TEXT NOT NULL DEFAULT '',
    "reason" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "decidedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE INDEX "TaskReview_taskId_idx" ON "TaskReview"("taskId");
CREATE INDEX "TaskReview_projectId_status_idx" ON "TaskReview"("projectId", "status");

CREATE TABLE "TaskRevision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 0,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL DEFAULT '',
    "actorJobTitle" TEXT NOT NULL DEFAULT '',
    "actorProjectRole" TEXT NOT NULL DEFAULT '',
    "field" TEXT NOT NULL DEFAULT '',
    "beforeJson" TEXT NOT NULL DEFAULT '',
    "afterJson" TEXT NOT NULL DEFAULT '',
    "reason" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "TaskRevision_taskId_idx" ON "TaskRevision"("taskId");
CREATE INDEX "TaskRevision_projectId_idx" ON "TaskRevision"("projectId");

CREATE TABLE "ChecklistItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "isDone" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdByLabel" TEXT NOT NULL DEFAULT '',
    "doneById" TEXT,
    "doneByLabel" TEXT NOT NULL DEFAULT '',
    "doneAt" DATETIME,
    "lastActionById" TEXT,
    "lastActionByLabel" TEXT NOT NULL DEFAULT '',
    "lastActionAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE INDEX "ChecklistItem_taskId_idx" ON "ChecklistItem"("taskId");
CREATE INDEX "ChecklistItem_projectId_idx" ON "ChecklistItem"("projectId");

CREATE TABLE "ChecklistItemEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT,
    "actorLabel" TEXT NOT NULL DEFAULT '',
    "actorJobTitle" TEXT NOT NULL DEFAULT '',
    "actorProjectRole" TEXT NOT NULL DEFAULT '',
    "meta" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChecklistItemEvent_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ChecklistItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ChecklistItemEvent_itemId_idx" ON "ChecklistItemEvent"("itemId");
