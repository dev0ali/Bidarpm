import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";

export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

/**
 * یک توکن بازیابی یک‌بارمصرف می‌سازد.
 * فقط برای استفادهٔ مدیر سامانه (CLI) یا سرویس ایمیل امن در آینده است.
 * توکن خام فقط یک‌بار به فراخوانی برگردانده می‌شود و در دیتابیس فقط Hash آن ذخیره می‌شود.
 */
export async function issuePasswordResetToken(
  userId: string
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

  // برای هر حساب فقط یک لینک بازیابی فعال نگه می‌داریم.
  // حذف توکن‌های قبلی و ساخت توکن جدید اتمیک است تا لینک قدیمی باقی نماند.
  await db.$transaction(async (tx) => {
    await tx.passwordReset.deleteMany({ where: { userId } });
    await tx.passwordReset.create({
      data: { userId, tokenHash: sha256(token), expiresAt },
    });
  });
  return { token, expiresAt };
}

export function buildResetLink(token: string, baseUrl?: string): string {
  const base = (
    baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}
