-- v1.6.4: رمز موقت و اجبار تغییر در اولین ورود، آخرین ورود کاربر (B164-09)
-- افزایشی؛ هیچ دادهٔ موجود حذف نمی‌شود.

ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "lastLoginAt" DATETIME;
