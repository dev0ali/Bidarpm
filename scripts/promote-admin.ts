/**
 * ارتقای امن یک کاربر فعال به نقش مدیر سامانه (SITE_ADMIN) — فقط برای مدیر سامانهٔ فعلی/راه‌اندازی اولیه.
 *
 * استفاده:
 *   bun run admin:promote user@example.com
 *
 * قواعد سند v1.5:
 *  - هیچ ایمیل یا رمزی در سورس ذخیره نمی‌شود.
 *  - حساب باید وجود داشته باشد و ACTIVE باشد.
 *  - عملیات در AdminAuditEvent ثبت می‌شود.
 *  - برای تنزل نقش، از پنل مدیریت سامانه استفاده کنید (با گارد آخرین مدیر فعال).
 */
import { db } from "../src/lib/db";
import { logAdminEvent } from "../src/lib/admin";

async function main() {
  const email = (process.argv[2] || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    console.error("Usage: bun run admin:promote <user@example.com>");
    process.exitCode = 1;
    return;
  }

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    console.error("No user found with that email.");
    process.exitCode = 1;
    return;
  }
  if (user.accountStatus !== "ACTIVE") {
    console.error("حساب کاربر فعال نیست؛ ابتدا حساب باید ACTIVE باشد.");
    process.exitCode = 1;
    return;
  }
  if (user.globalRole === "SITE_ADMIN") {
    console.log(`«${user.name}» از قبل مدیر سامانه است.`);
    return;
  }

  await db.user.update({ where: { id: user.id }, data: { globalRole: "SITE_ADMIN" } });

  // رویداد مدیریتی با شناسهٔ سیستمی ثبت می‌شود (actor = خود کاربر در راه‌اندازی اولیه).
  await logAdminEvent({
    actorId: user.id,
    actionType: "USER_PROMOTED_ADMIN",
    targetType: "user",
    targetId: user.id,
    detail: `bootstrap-cli:${email}`,
  });

  console.log(`«${user.name}» (${email}) به مدیر سامانه ارتقا یافت.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
