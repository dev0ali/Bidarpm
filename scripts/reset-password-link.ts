/**
 * ساخت لینک بازیابی رمز یک‌بارمصرف — فقط برای مدیر سامانه.
 *
 * استفاده:
 *   bun run password:reset user@example.com
 *
 * این اسکریپت روی سرور اجرا می‌شود و لینک را فقط در خروجی ترمینال چاپ می‌کند.
 * تا زمانی که ارسال ایمیل امن پیاده‌سازی نشود، این تنها مسیر رسمی بازیابی رمز است.
 */
import { db } from "../src/lib/db";
import { issuePasswordResetToken, buildResetLink } from "../src/lib/password-reset";
import { logSecurityEvent } from "../src/lib/security-log";

async function main() {
  const email = (process.argv[2] || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    console.error("Usage: bun run password:reset <user@example.com>");
    process.exitCode = 1;
    return;
  }

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    console.error("No user found with that email.");
    process.exitCode = 1;
    return;
  }

  const { token, expiresAt } = await issuePasswordResetToken(user.id);
  await logSecurityEvent({
    type: "PASSWORD_RESET_LINK_ISSUED",
    userId: user.id,
    email,
    detail: "cli",
  });

  console.log("One-time password reset link (valid for 60 minutes):");
  console.log(`Expires at: ${expiresAt.toISOString()}`);
  console.log(buildResetLink(token));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
