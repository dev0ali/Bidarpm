"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatRetryAfterFa, rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { logSecurityEvent } from "@/lib/security-log";
import type { ActionState } from "@/lib/actions/auth";

export async function updateProfile(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const name = String(formData.get("name") || "").trim();
  if (name.length < 2) return { ok: false, error: "نام باید حداقل ۲ حرف باشد." };

  await db.user.update({ where: { id: user.id }, data: { name } });
  revalidatePath("/settings");
  return { ok: true, success: "نام شما ذخیره شد." };
}

export async function changePassword(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const current = String(formData.get("currentPassword") || "");
  const next = String(formData.get("newPassword") || "");
  if (next.length < 8) {
    return { ok: false, error: "رمز جدید باید حداقل ۸ کاراکتر باشد." };
  }

  const ip = await getClientIp();
  const limit = await rateLimit(`change-password:${user.id}`, 5, 15 * 60 * 1000);
  if (!limit.ok) {
    return {
      ok: false,
      error: `تعداد تلاش‌ها زیاد بوده؛ حدود ${formatRetryAfterFa(limit.retryAfterSec)} بعد دوباره تلاش کنید.`,
    };
  }

  const record = await db.user.findUnique({ where: { id: user.id } });
  if (!record) return { ok: false, error: "حساب یافت نشد." };

  const ok = await bcrypt.compare(current, record.passwordHash);
  if (!ok) {
    await logSecurityEvent({
      type: "PASSWORD_CHANGE_FAILED",
      userId: user.id,
      email: user.email,
      ip,
      detail: "wrong-current-password",
    });
    return { ok: false, error: "رمز فعلی درست نیست." };
  }

  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(next, 12),
      // نشست‌های دیگر (و توکن‌های احتمالی قرض‌شده) بی‌اعتبار می‌شوند.
      sessionVersion: { increment: 1 },
    },
  });

  await logSecurityEvent({
    type: "PASSWORD_CHANGE_SUCCEEDED",
    userId: user.id,
    email: user.email,
    ip,
  });

  return {
    ok: true,
    success: "رمز عبور تغییر کرد. برای ادامه دوباره وارد شوید.",
  };
}

export async function setAiEnabled(enabled: boolean): Promise<void> {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { aiEnabled: enabled } });
  revalidatePath("/settings");
}

export async function updateNotificationPrefs(
  prefs: Record<string, boolean>
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const { parseNotificationPrefs } = await import("@/lib/notification-prefs");
    const clean = parseNotificationPrefs(JSON.stringify(prefs));
    await db.user.update({
      where: { id: user.id },
      data: { notificationPrefsJson: JSON.stringify(clean) },
    });
    revalidatePath("/settings");
    return { ok: true };
  } catch {
    return { ok: false, error: "ذخیرهٔ تنظیمات اعلان‌ها انجام نشد." };
  }
}
