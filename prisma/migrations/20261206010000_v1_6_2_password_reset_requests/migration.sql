-- v1.6.2: کانال درخواست بازیابی رمز بدون ورود (B-02)
-- افزایشی؛ هیچ جدول/ستون موجود حذف نمی‌شود.

CREATE TABLE "PasswordResetRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "ip" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" DATETIME,
    "processedById" TEXT,
    "adminNote" TEXT NOT NULL DEFAULT ''
);

CREATE INDEX "PasswordResetRequest_status_createdAt_idx" ON "PasswordResetRequest"("status", "createdAt");
CREATE INDEX "PasswordResetRequest_email_idx" ON "PasswordResetRequest"("email");
