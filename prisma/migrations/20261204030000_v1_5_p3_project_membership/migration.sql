-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "goal" TEXT NOT NULL DEFAULT '',
    "clientName" TEXT,
    "clientEmail" TEXT,
    "startDate" DATETIME,
    "deadline" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PLANNING',
    "color" TEXT NOT NULL DEFAULT '#0f766e',
    "riskNote" TEXT NOT NULL DEFAULT '',
    "healthStatus" TEXT NOT NULL DEFAULT 'ON_TRACK',
    "healthNote" TEXT NOT NULL DEFAULT '',
    "healthUpdatedAt" DATETIME,
    "labelsJson" TEXT NOT NULL DEFAULT '["Frontend","Backend","UI","Bug","Urgent"]',
    "code" TEXT NOT NULL DEFAULT '',
    "ownerId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "archivedAt" DATETIME,
    CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("archivedAt", "clientEmail", "clientName", "color", "createdAt", "deadline", "description", "goal", "healthNote", "healthStatus", "healthUpdatedAt", "id", "labelsJson", "name", "ownerId", "riskNote", "startDate", "status", "updatedAt") SELECT "archivedAt", "clientEmail", "clientName", "color", "createdAt", "deadline", "description", "goal", "healthNote", "healthStatus", "healthUpdatedAt", "id", "labelsJson", "name", "ownerId", "riskNote", "startDate", "status", "updatedAt" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE TABLE "new_ProjectMember" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'STAKEHOLDER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "addedById" TEXT,
    "removedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectMember_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ProjectMember" ("createdAt", "id", "projectId", "role", "userId") SELECT "createdAt", "id", "projectId", "role", "userId" FROM "ProjectMember";
DROP TABLE "ProjectMember";
ALTER TABLE "new_ProjectMember" RENAME TO "ProjectMember";
CREATE INDEX "ProjectMember_projectId_idx" ON "ProjectMember"("projectId");
CREATE INDEX "ProjectMember_userId_idx" ON "ProjectMember"("userId");
CREATE UNIQUE INDEX "ProjectMember_projectId_userId_key" ON "ProjectMember"("projectId", "userId");
CREATE TABLE "new_Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "dueDate" DATETIME,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT NOT NULL,
    "documentId" TEXT,
    "type" TEXT NOT NULL DEFAULT 'TASK',
    "position" INTEGER NOT NULL DEFAULT 0,
    "startDate" DATETIME,
    "estimateSize" TEXT NOT NULL DEFAULT '',
    "labelsJson" TEXT NOT NULL DEFAULT '[]',
    "checklistJson" TEXT NOT NULL DEFAULT '[]',
    "isBlocked" BOOLEAN NOT NULL DEFAULT false,
    "blockedReason" TEXT NOT NULL DEFAULT '',
    "timeSpentMinutes" INTEGER NOT NULL DEFAULT 0,
    "timeLogJson" TEXT NOT NULL DEFAULT '[]',
    "timeVisibleClient" BOOLEAN NOT NULL DEFAULT false,
    "parentTaskId" TEXT,
    "epicId" TEXT,
    "targetReleaseId" TEXT,
    "milestoneId" TEXT,
    "assigneeId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Task_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Task_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Task_parentTaskId_fkey" FOREIGN KEY ("parentTaskId") REFERENCES "Task" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Task_epicId_fkey" FOREIGN KEY ("epicId") REFERENCES "Task" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Task_targetReleaseId_fkey" FOREIGN KEY ("targetReleaseId") REFERENCES "Release" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Task_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Task" ("blockedReason", "checklistJson", "createdAt", "createdByUserId", "description", "documentId", "dueDate", "epicId", "estimateSize", "id", "isBlocked", "isPrivate", "labelsJson", "milestoneId", "parentTaskId", "position", "priority", "projectId", "startDate", "status", "targetReleaseId", "timeLogJson", "timeSpentMinutes", "timeVisibleClient", "title", "type", "updatedAt") SELECT "blockedReason", "checklistJson", "createdAt", "createdByUserId", "description", "documentId", "dueDate", "epicId", "estimateSize", "id", "isBlocked", "isPrivate", "labelsJson", "milestoneId", "parentTaskId", "position", "priority", "projectId", "startDate", "status", "targetReleaseId", "timeLogJson", "timeSpentMinutes", "timeVisibleClient", "title", "type", "updatedAt" FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE INDEX "Task_projectId_idx" ON "Task"("projectId");
CREATE INDEX "Task_projectId_status_position_idx" ON "Task"("projectId", "status", "position");
CREATE INDEX "Task_parentTaskId_idx" ON "Task"("parentTaskId");
CREATE INDEX "Task_epicId_idx" ON "Task"("epicId");
CREATE INDEX "Task_targetReleaseId_idx" ON "Task"("targetReleaseId");
CREATE INDEX "Task_milestoneId_idx" ON "Task"("milestoneId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- BackfillData: نگاشت نقش‌های قدیمی به نقش‌های پروژه‌ای v1.5 (idempotent)
UPDATE "ProjectMember" SET "role" = 'PROJECT_MANAGER' WHERE "role" = 'OWNER';
UPDATE "ProjectMember" SET "role" = 'STAKEHOLDER' WHERE "role" = 'CLIENT';

-- تولید کد کوتاه یکتا برای پروژه‌های موجود (idempotent)
UPDATE "Project" SET "code" = 'BDR-' || (1000 + CAST(rowid AS TEXT)) WHERE "code" = '' OR "code" IS NULL;

-- تنظیم پیش‌فرض: ساخت پروژه برای همهٔ اعضای فعال مجاز است
INSERT OR IGNORE INTO "AppSetting" ("key", "value", "updatedAt") VALUES ('ALLOW_MEMBER_PROJECT_CREATION', 'true', CURRENT_TIMESTAMP);
