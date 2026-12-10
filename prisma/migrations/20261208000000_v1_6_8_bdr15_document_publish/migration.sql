-- BDR-15: انتشار سند در سطح نسخه (v1.6.8)
-- فقط نسخه‌هایی که publishedAt دارند در نمای کارفرما دیده می‌شوند.
ALTER TABLE "DocumentVersion" ADD COLUMN "publishedAt" DATETIME;
ALTER TABLE "DocumentVersion" ADD COLUMN "publishedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL;
CREATE INDEX "DocumentVersion_publishedAt_idx" ON "DocumentVersion"("publishedAt");

-- Backfill: سندهای منتشرشدهٔ موجود — نسخهٔ جاری آن‌ها به‌عنوان آخرین نسخهٔ منتشرشده علامت می‌خورد
-- تا نمای کارفرما همان محتوای قبلی را همچنان ببیند و پیش‌نویس‌های بعدی پنهان بمانند.
UPDATE "DocumentVersion" 
SET "publishedAt" = COALESCE(
  (SELECT d."updatedAt" FROM "Document" d WHERE d."id" = "DocumentVersion"."documentId"),
  "DocumentVersion"."createdAt"
),
"publishedById" = (SELECT d."updatedById" FROM "Document" d WHERE d."id" = "DocumentVersion"."documentId")
WHERE "isCurrent" = 1
  AND "documentId" IN (SELECT "id" FROM "Document" WHERE "isPublished" = 1);
