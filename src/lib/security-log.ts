import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";

export type SecurityEventInput = {
  type: string;
  userId?: string | null;
  email?: string | null;
  ip?: string | null;
  detail?: string;
};

/**
 * رویدادهای حساس را بدون ذخیرهٔ ایمیل خام یا توکن ثبت می‌کند.
 * خطا در ثبت رویداد نباید مسیر اصلی (مثل تغییر رمز) را متوقف کند.
 */
export async function logSecurityEvent(event: SecurityEventInput): Promise<void> {
  try {
    await db.securityEvent.create({
      data: {
        type: event.type,
        userId: event.userId ?? null,
        emailHash: event.email ? sha256(event.email.trim().toLowerCase()) : "",
        ip: event.ip ?? "",
        detail: event.detail ?? "",
      },
    });
  } catch (error) {
    console.error("[security] failed to record security event", error);
  }
}
