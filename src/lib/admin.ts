import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/session";

/**
 * ابزارهای نقش سراسری «مدیر سامانه» (SITE_ADMIN).
 * قواعد سند v1.5:
 *  - حداقل یک مدیر فعال همیشه باید وجود داشته باشد.
 *  - عملیات‌های مدیریتی مهم در AdminAuditEvent ثبت می‌شوند.
 *  - دسترسی مدیر به محتوای پیام خصوصی کاربران موضوع این نقش نیست.
 */

export type AdminAuditInput = {
  actorId: string;
  actionType: string;
  targetType?: string;
  targetId?: string;
  detail?: string;
};

/** ثبت رویداد مدیریتی. شکست ثبت هرگز عملیات اصلی را ساقط نمی‌کند. */
export async function logAdminEvent(input: AdminAuditInput): Promise<void> {
  try {
    await db.adminAuditEvent.create({
      data: {
        actorId: input.actorId,
        actionType: input.actionType,
        targetType: input.targetType ?? "",
        targetId: input.targetId ?? "",
        detail: input.detail ?? "",
      },
    });
  } catch (err) {
    console.error("[admin-audit] ثبت رویداد ناموفق بود:", err);
  }
}

/** بررسی نقش مدیر سامانه بدون ریدایرکت (برای نمایش شرطی UI). */
export function isSiteAdmin(user: { globalRole?: string } | null | undefined): boolean {
  return user?.globalRole === "SITE_ADMIN";
}

/** گارد دسترسی صفحه/اکشن مدیر — در صورت عدم دسترسی کاربر به خانه هدایت می‌شود. */
export async function requireSiteAdmin(user: SessionUser): Promise<SessionUser> {
  if (user.globalRole !== "SITE_ADMIN") {
    redirect("/dashboard");
  }
  return user;
}

const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "فعال",
  INVITED: "دعوت‌شده",
  SUSPENDED: "تعلیق‌شده",
  DISABLED: "غیرفعال",
};

/** برچسب فارسی وضعیت حساب. */
export function accountStatusLabel(status: string): string {
  return ACCOUNT_STATUS_LABELS[status] ?? status;
}
