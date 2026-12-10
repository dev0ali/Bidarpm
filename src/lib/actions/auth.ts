"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { formatRetryAfterFa, rateLimit } from "@/lib/rate-limit";
import { sha256 } from "@/lib/crypto";
import { getClientIp } from "@/lib/request";
import { logSecurityEvent } from "@/lib/security-log";
import { isRegistrationEnabled } from "@/lib/settings";

export type ActionState = {
  ok: boolean;
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[]>;
  resetLink?: string;
  meta?: Record<string, unknown>;
};

const registerSchema = z.object({
  name: z.string().trim().min(2, "نام باید حداقل ۲ حرف باشد"),
  email: z.email("ایمیل معتبر وارد کنید"),
  password: z.string().min(8, "رمز عبور باید حداقل ۸ کاراکتر باشد"),
});

export async function registerDeveloper(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  // B164-08: ثبت‌نام عمومی به‌صورت پیش‌فرض بسته است؛ حساب‌ها را مدیر می‌سازد.
  if (!(await isRegistrationEnabled())) {
    return { ok: false, error: "ثبت‌نام عمومی فعال نیست. حساب‌ها را مدیر سامانه می‌سازد." };
  }
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "لطفاً خطاهای فرم را برطرف کنید.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const email = parsed.data.email.toLowerCase();
  const ip = await getClientIp();
  const ipLimit = await rateLimit(`register-ip:${ip}`, 10, 60 * 60 * 1000);
  if (!ipLimit.ok) {
    return {
      ok: false,
      error: `تعداد تلاش‌ها زیاد بوده؛ حدود ${formatRetryAfterFa(ipLimit.retryAfterSec)} بعد دوباره تلاش کنید.`,
    };
  }
  const limit = await rateLimit(`register:${email}`, 5, 60 * 60 * 1000);
  if (!limit.ok) {
    return {
      ok: false,
      error: `تعداد تلاش‌ها زیاد بوده؛ حدود ${formatRetryAfterFa(limit.retryAfterSec)} بعد دوباره تلاش کنید.`,
    };
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    // برای جلوگیری از کشف حساب، پیام یکسان با حالت موفق برمی‌گردد.
    return {
      ok: true,
      success:
        "درخواست ثبت‌نام دریافت شد. اگر این ایمیل قبلاً ثبت نشده باشد، حساب ساخته شده است؛ اکنون وارد شوید.",
    };
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  // تولید Username یکتا از ایمیل (بخش محلی) — v1.5
  const localPart = email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 30);
  let username = localPart || `user${Date.now().toString(36)}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const clash = await db.user.findUnique({ where: { username } });
    if (!clash) break;
    username = `${localPart}${Date.now().toString(36).slice(-4)}`;
  }

  await db.user.create({
    data: { name: parsed.data.name, email, passwordHash, role: "DEVELOPER", username },
  });

  return { ok: true, success: "حساب ساخته شد. اکنون وارد شوید." };
}

/*
 * بازیابی خودکار رمز عبور عمداً غیرفعال است.
 * تا زمانی که ارسال ایمیل امن پیاده‌سازی نشود، هیچ لینکی در رابط کاربری ساخته یا نمایش داده نمی‌شود.
 * مدیر سامانه با اسکریپت scripts/reset-password-link.ts لینک یک‌بارمصرف می‌سازد.
 */

const resetSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8, "رمز عبور باید حداقل ۸ کاراکتر باشد"),
});

export async function resetPassword(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = resetSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { ok: false, error: "رمز عبور باید حداقل ۸ کاراکتر باشد." };
  }

  const ip = await getClientIp();
  const ipLimit = await rateLimit(`password-reset-ip:${ip}`, 10, 15 * 60 * 1000);
  if (!ipLimit.ok) {
    return {
      ok: false,
      error: `تعداد تلاش‌ها زیاد بوده؛ حدود ${formatRetryAfterFa(ipLimit.retryAfterSec)} بعد دوباره تلاش کنید.`,
    };
  }

  const tokenHash = sha256(parsed.data.token);
  const tokenLimit = await rateLimit(
    `password-reset-token:${tokenHash.slice(0, 24)}`,
    5,
    15 * 60 * 1000
  );
  if (!tokenLimit.ok) {
    return {
      ok: false,
      error: `تعداد تلاش‌ها زیاد بوده؛ حدود ${formatRetryAfterFa(tokenLimit.retryAfterSec)} بعد دوباره تلاش کنید.`,
    };
  }

  const record = await db.passwordReset.findUnique({ where: { tokenHash } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    await logSecurityEvent({
      type: "PASSWORD_RESET_FAILED",
      ip,
      detail: record ? "expired-or-used" : "unknown-token",
    });
    return { ok: false, error: "این لینک بازیابی معتبر نیست یا منقضی شده است." };
  }

  const user = await db.user.findUnique({
    where: { id: record.userId },
    select: { email: true },
  });
  if (!user) {
    return { ok: false, error: "این لینک بازیابی معتبر نیست یا منقضی شده است." };
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  try {
    await db.$transaction(async (tx) => {
      // رزرو اتمیک توکن؛ دو درخواست هم‌زمان نمی‌توانند از یک لینک استفاده کنند.
      const claimed = await tx.passwordReset.updateMany({
        where: {
          id: record.id,
          usedAt: null,
          expiresAt: { gte: new Date() },
        },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new Error("PASSWORD_RESET_TOKEN_ALREADY_USED");
      }

      await tx.user.update({
        where: { id: record.userId },
        data: {
          passwordHash,
          // همهٔ نشست‌های قبلی (از جمله نشست مهاجم احتمالی) بی‌اعتبار می‌شوند.
          sessionVersion: { increment: 1 },
        },
      });

      await tx.passwordReset.deleteMany({
        where: { userId: record.userId, usedAt: null },
      });
    });
  } catch {
    await logSecurityEvent({
      type: "PASSWORD_RESET_FAILED",
      userId: record.userId,
      email: user.email,
      ip,
      detail: "token-already-used",
    });
    return { ok: false, error: "این لینک بازیابی معتبر نیست یا منقضی شده است." };
  }

  await logSecurityEvent({
    type: "PASSWORD_RESET_SUCCEEDED",
    userId: record.userId,
    email: user.email,
    ip,
  });

  return {
    ok: true,
    success:
      "رمز عبور تغییر کرد. نشست‌های قبلی بی‌اعتبار شدند؛ اکنون با رمز جدید وارد شوید.",
  };
}
