-- BDR-169-01 / v1.6.9 — تعویض یک‌بارهٔ رمز حساب‌های نمونه روی دیتابیس مستقر
-- این migration فقط یک‌بار اثر می‌گذارد؛ نشانگر آن رویداد PASSWORD_RESET با
-- detail='credential-rotation:v1.6.9' در جدول SecurityEvent است. رمز جدید در
-- هیچ فایلی ذخیره نشده و فقط هش bcrypt آن در اینجا آمده است.

-- ۱) جدول محدودسازی نرخ پایدار (BDR-169-03)
CREATE TABLE IF NOT EXISTS "RateLimitBucket" (
    "keyHash" TEXT NOT NULL PRIMARY KEY,
    "windowStart" DATETIME NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "blockedUntil" DATETIME,
    "updatedAt" DATETIME NOT NULL
);

-- ۲) تعویض هش رمز + ابطال نشست‌ها (sessionVersion+1) + الزام تغییر رمز
--    فقط برای حساب‌های ACTIVE؛ حساب تعلیق‌شده mustChangePassword نمی‌گیرد.

UPDATE "User" SET
  "passwordHash" = '$2b$12$xOSZYutkRFkp4jDBR8e08.NWMD4omXT04avSbDyTrfJetzk6EAG6G',
  "sessionVersion" = "sessionVersion" + 1,
  "mustChangePassword" = 1
WHERE "email" = 'dev@example.com'
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-rotation:v1.6.9'
      AND s."userId" = "User"."id"
  );

UPDATE "User" SET
  "passwordHash" = '$2b$12$tGgCFM4Lur/38zUq9tWu1.ng/k9GaVsB2IyAOgeDSvLZlVY6Jsb62',
  "sessionVersion" = "sessionVersion" + 1,
  "mustChangePassword" = 1
WHERE "email" = 'client@example.com'
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-rotation:v1.6.9'
      AND s."userId" = "User"."id"
  );

UPDATE "User" SET
  "passwordHash" = '$2b$12$ctJYJdIx.opjhu8Mk2o4XeTotE5zfeYcVR4GPRqw1F7RTh3eIaVe.',
  "sessionVersion" = "sessionVersion" + 1,
  "mustChangePassword" = 1
WHERE "email" IN (
    'reza@bidar.local', 'neda@bidar.local', 'ali@bidar.local', 'maryam@bidar.local',
    'kaveh@bidar.local', 'elham@bidar.local', 'pouya@bidar.local', 'negar@bidar.local'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-rotation:v1.6.9'
      AND s."userId" = "User"."id"
  );

-- حساب تعلیق‌شده: فقط هش عوض می‌شود؛ SUSPENDED و mustChangePassword تغییر نمی‌کند.
UPDATE "User" SET
  "passwordHash" = '$2b$12$ctJYJdIx.opjhu8Mk2o4XeTotE5zfeYcVR4GPRqw1F7RTh3eIaVe.',
  "sessionVersion" = "sessionVersion" + 1
WHERE "email" = 'amir@bidar.local'
  AND "accountStatus" = 'SUSPENDED'
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-rotation:v1.6.9'
      AND s."userId" = "User"."id"
  );

-- ۳) ثبت نشانگر یک‌باره (رویداد چرخش رمز) برای هر حساب — بعد از UPDATEها
INSERT INTO "SecurityEvent" ("id", "type", "userId", "emailHash", "ip", "detail")
SELECT lower(hex(randomblob(12))), 'PASSWORD_RESET', u."id", '', '', 'credential-rotation:v1.6.9'
FROM "User" u
WHERE u."email" IN (
    'dev@example.com', 'client@example.com',
    'reza@bidar.local', 'neda@bidar.local', 'ali@bidar.local', 'maryam@bidar.local',
    'kaveh@bidar.local', 'elham@bidar.local', 'pouya@bidar.local', 'negar@bidar.local',
    'amir@bidar.local'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-rotation:v1.6.9'
      AND s."userId" = u."id"
  );
