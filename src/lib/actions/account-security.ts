"use server";

import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { formatRetryAfterFa, rateLimit } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { requireUser } from "@/lib/session";
import type { ActionState } from "@/lib/actions/auth";

/**
 * تغییر اجباری رمز در اولین ورود با رمز موقت (B164-09).
 * پس از تغییر، همهٔ نشست‌ها (از جمله نشست فعلی) باطل می‌شوند و کاربر دوباره وارد می‌شود.
 */
export async function changePasswordOnFirstLogin(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const currentPassword = String(formData.get("currentPassword") || "");
  const newPassword = String(formData.get("newPassword") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (!currentPassword) return { ok: false, error: "رمز موقت فعلی را وارد کنید." };
  if (newPassword.length < 8) {
    return { ok: false, error: "رمز جدید باید حداقل ۸ کاراکتر باشد." };
  }
  if (newPassword !== confirmPassword) {
    return { ok: false, error: "تکرار رمز جدید با رمز جدید یکسان نیست." };
  }

  const limit = await rateLimit(`change-password:${user.id}`, 5, 15 * 60 * 1000);
  if (!limit.ok) {
    return {
      ok: false,
      error: `تعداد تلاش‌ها زیاد بوده؛ حدود ${formatRetryAfterFa(limit.retryAfterSec)} بعد دوباره تلاش کنید.`,
    };
  }

  const dbUser = await db.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true, mustChangePassword: true },
  });
  if (!dbUser) return { ok: false, error: "حساب کاربری یافت نشد." };

  const currentOk = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!currentOk) return { ok: false, error: "رمز موقت فعلی درست نیست." };

  const sameAsCurrent = await bcrypt.compare(newPassword, dbUser.passwordHash);
  if (sameAsCurrent) {
    return { ok: false, error: "رمز جدید نباید همان رمز موقت باشد." };
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        // همهٔ نشست‌ها، از جمله نشست فعلی، بی‌اعتبار می‌شوند.
        sessionVersion: { increment: 1 },
      },
    });
  });

  await logSecurityEvent({
    type: "PASSWORD_CHANGED_FIRST_LOGIN",
    userId: user.id,
    email: user.email,
    detail: "must-change-password",
  });

  return {
    ok: true,
    success: "رمز عبور تغییر کرد. نشست‌های قبلی بی‌اعتبار شدند؛ اکنون با رمز جدید وارد شوید.",
  };
}
