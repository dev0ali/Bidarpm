-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN "dueDate" DATETIME;
ALTER TABLE "Conversation" ADD COLUMN "decision" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Conversation" ADD COLUMN "decisionByName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Conversation" ADD COLUMN "decidedAt" DATETIME;

-- AlterTable
ALTER TABLE "Idea" ADD COLUMN "isChangeRequest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Idea" ADD COLUMN "estimateNote" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "GitCommit" ADD COLUMN "clientSummary" TEXT NOT NULL DEFAULT '';
ALTER TABLE "GitCommit" ADD COLUMN "summaryPublished" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "GitCommit" ADD COLUMN "linkedTaskId" TEXT REFERENCES "Task"("id") ON DELETE SET NULL;

-- AlterTable
ALTER TABLE "Release" ADD COLUMN "title" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Release" ADD COLUMN "knownIssues" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "GitCommit_linkedTaskId_idx" ON "GitCommit"("linkedTaskId");
