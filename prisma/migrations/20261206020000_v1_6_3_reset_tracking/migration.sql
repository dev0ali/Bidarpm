-- v1.6.3: کد پیگیری درخواست بازیابی (B163-02)
-- افزایشی؛ ردیف‌های موجود پیش از ساخت ایندکس یکتا، کد یکتا می‌گیرند.

ALTER TABLE "PasswordResetRequest" ADD COLUMN "trackingCode" TEXT NOT NULL DEFAULT '';

UPDATE "PasswordResetRequest"
SET "trackingCode" = 'PR-' || printf('%06d', rowid)
WHERE "trackingCode" = '';

CREATE UNIQUE INDEX "PasswordResetRequest_trackingCode_key" ON "PasswordResetRequest"("trackingCode");
