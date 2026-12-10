-- Additive v1.4 work management schema migration (preserves all existing tables and rows)

-- User
ALTER TABLE "User" ADD COLUMN "notificationPrefsJson" TEXT NOT NULL DEFAULT '{}';

-- Project
ALTER TABLE "Project" ADD COLUMN "healthStatus" TEXT NOT NULL DEFAULT 'ON_TRACK';
ALTER TABLE "Project" ADD COLUMN "healthNote" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Project" ADD COLUMN "healthUpdatedAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "labelsJson" TEXT NOT NULL DEFAULT '["Frontend","Backend","UI","Bug","Urgent"]';

-- Milestone (created before Task FK references)
CREATE TABLE "Milestone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "dueDate" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Milestone_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Milestone_projectId_idx" ON "Milestone"("projectId");

-- Release
ALTER TABLE "Release" ADD COLUMN "targetDate" DATETIME;
ALTER TABLE "Release" ADD COLUMN "clientSummary" TEXT NOT NULL DEFAULT '';

-- Task
ALTER TABLE "Task" ADD COLUMN "type" TEXT NOT NULL DEFAULT 'TASK';
ALTER TABLE "Task" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Task" ADD COLUMN "startDate" DATETIME;
ALTER TABLE "Task" ADD COLUMN "estimateSize" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Task" ADD COLUMN "labelsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Task" ADD COLUMN "checklistJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Task" ADD COLUMN "isBlocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Task" ADD COLUMN "blockedReason" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Task" ADD COLUMN "timeSpentMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Task" ADD COLUMN "timeLogJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "Task" ADD COLUMN "timeVisibleClient" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Task" ADD COLUMN "parentTaskId" TEXT REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Task" ADD COLUMN "epicId" TEXT REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Task" ADD COLUMN "targetReleaseId" TEXT REFERENCES "Release"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Task" ADD COLUMN "milestoneId" TEXT REFERENCES "Milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Task_projectId_status_position_idx" ON "Task"("projectId", "status", "position");
CREATE INDEX "Task_parentTaskId_idx" ON "Task"("parentTaskId");
CREATE INDEX "Task_epicId_idx" ON "Task"("epicId");
CREATE INDEX "Task_targetReleaseId_idx" ON "Task"("targetReleaseId");
CREATE INDEX "Task_milestoneId_idx" ON "Task"("milestoneId");

-- Idea (Request Center)
ALTER TABLE "Idea" ADD COLUMN "requestType" TEXT NOT NULL DEFAULT 'FEATURE';
ALTER TABLE "Idea" ADD COLUMN "detailsJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "Idea" ADD COLUMN "developerNote" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Idea" ADD COLUMN "clientReply" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Idea" ADD COLUMN "convertedTaskId" TEXT REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Idea_convertedTaskId_idx" ON "Idea"("convertedTaskId");

-- TaskLink
CREATE TABLE "TaskLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "sourceTaskId" TEXT NOT NULL,
    "targetTaskId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'BLOCKS',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskLink_sourceTaskId_fkey" FOREIGN KEY ("sourceTaskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskLink_targetTaskId_fkey" FOREIGN KEY ("targetTaskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TaskLink_sourceTaskId_targetTaskId_key" ON "TaskLink"("sourceTaskId", "targetTaskId");
CREATE INDEX "TaskLink_projectId_idx" ON "TaskLink"("projectId");
CREATE INDEX "TaskLink_targetTaskId_idx" ON "TaskLink"("targetTaskId");

-- ProjectUpdate
CREATE TABLE "ProjectUpdate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "health" TEXT NOT NULL DEFAULT 'ON_TRACK',
    "title" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL,
    "completedItems" TEXT NOT NULL DEFAULT '',
    "inProgressItems" TEXT NOT NULL DEFAULT '',
    "nextSteps" TEXT NOT NULL DEFAULT '',
    "blockers" TEXT NOT NULL DEFAULT '',
    "clientNeeds" TEXT NOT NULL DEFAULT '',
    "deadlineNote" TEXT NOT NULL DEFAULT '',
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" DATETIME,
    "editHistoryJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ProjectUpdate_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ProjectUpdate_projectId_isPublished_idx" ON "ProjectUpdate"("projectId", "isPublished");

-- SavedView
CREATE TABLE "SavedView" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "projectId" TEXT,
    "title" TEXT NOT NULL,
    "viewType" TEXT NOT NULL DEFAULT 'BOARD',
    "filtersJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SavedView_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SavedView_userId_projectId_idx" ON "SavedView"("userId", "projectId");

-- AutomationRule
CREATE TABLE "AutomationRule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastRunAt" DATETIME,
    "lastResult" TEXT NOT NULL DEFAULT '',
    "lastDedupeKey" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AutomationRule_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AutomationRule_projectId_ruleKey_key" ON "AutomationRule"("projectId", "ruleKey");
CREATE INDEX "AutomationRule_projectId_idx" ON "AutomationRule"("projectId");
