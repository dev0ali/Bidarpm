#!/usr/bin/env node
/**
 * تعویض رمز حساب‌های نمونه — v1.6.9 (BDR-169-01)
 *
 * برای هر حساب:
 *  - هش bcrypt (۱۲ دور) رمز جدید ساخته می‌شود؛
 *  - sessionVersion یک واحد افزایش می‌یابد (هر توکن JWT قبلی باطل می‌شود)؛
 *  - برای حساب‌های ACTIVE مقدار mustChangePassword روشن می‌شود (هدایت به /change-password)؛
 *  - SecurityEvent از نوع PASSWORD_RESET ثبت می‌شود (بدون رمز خام در detail).
 *
 * رمز جدید تصادفی و فقط روی stdout (ترمینال اجراکننده) چاپ می‌شود؛ در هیچ
 * فایل، لاگ، کامیت یا رویدادی ذخیره نمی‌شود. خروجی را به مدیر سامانه تحویل
 * دهید و این ترمینال را در لاگ عمومی نگه ندارید.
 *
 * اجرا:  node scripts/rotate-demo-passwords.mjs
 * اختیاری: مقدار رمزها را با متغیر محیطی تعیین کنید (QA_DEV_PASSWORD،
 *          QA_CLIENT_PASSWORD، QA_DEMO_PASSWORD)؛ در نبود آن‌ها رمز تصادفی
 *          ساخته می‌شود.
 */
import crypto from "node:crypto";
import path from "node:path";
import process from "node:process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATABASE_URL =
  process.env.DATABASE_URL || `file:${path.join(ROOT, "db", "custom.db")}`;
const prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });

const UNIQUE_ACCOUNTS = ["dev@example.com", "client@example.com"];
const DEMO_ACCOUNTS = [
  "reza@bidar.local",
  "neda@bidar.local",
  "ali@bidar.local",
  "maryam@bidar.local",
  "kaveh@bidar.local",
  "elham@bidar.local",
  "pouya@bidar.local",
  "negar@bidar.local",
];
const SUSPENDED_ACCOUNTS = ["amir@bidar.local"];

function genPassword() {
  // ۱۲ کاراکتر از الفبای امن URL؛ برای حساب نمونه کافی و تایپ‌شدنی است.
  return crypto.randomBytes(9).toString("base64url");
}

function sha256(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

const credentials = [];

async function rotate(email, password, { suspended = false } = {}) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`حساب پیدا نشد: ${email}`);
    process.exitCode = 1;
    return;
  }
  if (suspended && user.accountStatus !== "SUSPENDED") {
    console.error(`هشدار: ${email} انتظار می‌رفت SUSPENDED باشد ولی ${user.accountStatus} است.`);
  }

  const passwordHash = bcrypt.hashSync(password, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      sessionVersion: { increment: 1 },
      // حساب تعلیق‌شده باید SUSPENDED بماند و mustChangePassword برای آن تنظیم نشود.
      mustChangePassword: suspended ? user.mustChangePassword : true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      globalRole: true,
      accountStatus: true,
      sessionVersion: true,
      mustChangePassword: true,
    },
  });

  await prisma.securityEvent.create({
    data: {
      type: "PASSWORD_RESET",
      userId: user.id,
      emailHash: sha256(email.trim().toLowerCase()),
      ip: "",
      detail: "credential-rotation:v1.6.9",
    },
  });

  credentials.push({
    name: user.name,
    email,
    globalRole: user.globalRole,
    status: user.accountStatus,
    sessionVersion: user.sessionVersion + 1,
    password: suspended ? "(تصادفی — تحویل نمی‌شود؛ حساب تعلیق‌شده)" : password,
  });
}

const devPassword = process.env.QA_DEV_PASSWORD || genPassword();
const clientPassword = process.env.QA_CLIENT_PASSWORD || genPassword();
const demoPassword = process.env.QA_DEMO_PASSWORD || genPassword();

await rotate("dev@example.com", devPassword);
await rotate("client@example.com", clientPassword);
for (const email of DEMO_ACCOUNTS) {
  await rotate(email, demoPassword);
}
for (const email of SUSPENDED_ACCOUNTS) {
  await rotate(email, genPassword(), { suspended: true });
}

await prisma.$disconnect();

console.log("=== تعویض رمز حساب‌های نمونه (v1.6.9 / BDR-169-01) ===");
console.log("رمزهای زیر فقط در همین خروجی آمده‌اند و در هیچ فایلی ذخیره نشده‌اند.");
console.log("حساب‌های فعال در اولین ورود به /change-password هدایت می‌شوند.");
console.log("");
for (const row of credentials) {
  console.log(
    `${row.email}  |  ${row.name}  |  ${row.globalRole}  |  ${row.status}  |  sessionVersion=${row.sessionVersion}`
  );
  console.log(`    رمز: ${row.password}`);
}
console.log("");
console.log(
  credentials.filter((c) => c.password.startsWith("(")).length > 0
    ? "حساب تعلیق‌شده فقط هش عوض کرد و رمز تصادفی آن تحویل نمی‌شود."
    : ""
);
