-- v1.6.9.3 hotfix — همگرایی همهٔ حساب‌های نمونه با برگهٔ رسمی اعتبارنامه‌ها
--
-- زمینه: پس از چرخش v1.6.9، دو حساب (dev@example.com و ali@bidar.local) در جریان
-- «تغییر اجباری رمز» رمز جدید گرفته بودند و بقیهٔ حساب‌ها با mustChangePassword=1
-- بلافاصله پس از ورود به صفحهٔ تغییر رمز هدایت می‌شدند. نتیجه: برگهٔ اعتبارنامه‌های
-- نمونه عملاً قابل استفاده نبود.
--
-- این migration هر ۱۰ حساب نمونه را روی «همان هش‌های رسمی rotation-v169.sql»
-- برمی‌گرداند، الزام تغییر رمز را برمی‌دارد (mustChangePassword=0) و نشست‌های
-- قدیمی را باطل می‌کند (sessionVersion+1) تا ورود مستقیم با رمز برگه ممکن شود.
--
-- idempotent: نشانگر هر حساب رویداد PASSWORD_RESET با detail='credential-fix:v1.6.9.3' است.
-- حساب تعلیق‌شدهٔ amir@bidar.local عمداً دست‌نخورده می‌ماند (خارج از برگه است).

-- ۱) dev@example.com — رمز برگه: هش رسمی چرخش
UPDATE "User" SET
  "passwordHash" = '$2b$12$xOSZYutkRFkp4jDBR8e08.NWMD4omXT04avSbDyTrfJetzk6EAG6G',
  "mustChangePassword" = 0,
  "sessionVersion" = "sessionVersion" + 1
WHERE "email" = 'dev@example.com'
  AND "accountStatus" = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-fix:v1.6.9.3'
      AND s."userId" = "User"."id"
  );

-- ۲) client@example.com — رمز برگه: هش رسمی چرخش
UPDATE "User" SET
  "passwordHash" = '$2b$12$tGgCFM4Lur/38zUq9tWu1.ng/k9GaVsB2IyAOgeDSvLZlVY6Jsb62',
  "mustChangePassword" = 0,
  "sessionVersion" = "sessionVersion" + 1
WHERE "email" = 'client@example.com'
  AND "accountStatus" = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-fix:v1.6.9.3'
      AND s."userId" = "User"."id"
  );

-- ۳) هشت حساب دمو — رمز برگه: هش رسمی چرخش
UPDATE "User" SET
  "passwordHash" = '$2b$12$ctJYJdIx.opjhu8Mk2o4XeTotE5zfeYcVR4GPRqw1F7RTh3eIaVe.',
  "mustChangePassword" = 0,
  "sessionVersion" = "sessionVersion" + 1
WHERE "email" IN (
    'reza@bidar.local', 'neda@bidar.local', 'ali@bidar.local', 'maryam@bidar.local',
    'kaveh@bidar.local', 'elham@bidar.local', 'pouya@bidar.local', 'negar@bidar.local'
  )
  AND "accountStatus" = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-fix:v1.6.9.3'
      AND s."userId" = "User"."id"
  );

-- ۴) ثبت نشانگر یک‌بارمصرف برای هر حساب اصلاح‌شده
INSERT INTO "SecurityEvent" ("id", "type", "userId", "emailHash", "ip", "detail")
SELECT lower(hex(randomblob(12))), 'PASSWORD_RESET', u."id", '', '', 'credential-fix:v1.6.9.3'
FROM "User" u
WHERE u."email" IN (
    'dev@example.com', 'client@example.com',
    'reza@bidar.local', 'neda@bidar.local', 'ali@bidar.local', 'maryam@bidar.local',
    'kaveh@bidar.local', 'elham@bidar.local', 'pouya@bidar.local', 'negar@bidar.local'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "SecurityEvent" s
    WHERE s."type" = 'PASSWORD_RESET'
      AND s."detail" = 'credential-fix:v1.6.9.3'
      AND s."userId" = u."id"
  );
