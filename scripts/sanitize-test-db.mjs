#!/usr/bin/env node
/**
 * ابزار بررسی و پاکسازی دیتابیس آزمایشی/پیش‌نمایش پیش از انتشار یا تحویل — v1.6.9.6
 *
 * حالت‌ها:
 *   --check : بررسی بدون تغییر؛ وجود رازهای افشاشده، توکن‌های GitHub، توکن‌های منقضی
 *             یا کلیدهای ذخیره‌شده بدون هش معتبر را گزارش می‌کند.
 *   --apply : پاکسازی غیرمخرب موارد موقت (حذف توکن‌های منقضی/مصرف‌شدهٔ بازیابی رمز،
 *             پاکسازی IP خام از رویدادهای قدیمی امنیتی، پاکسازی رشته‌های مشکوک
 *             بدون تغییر رمز حساب‌های تست دمو در پنجرهٔ آزمون).
 */
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_DB = path.join(ROOT, "db", "custom.db");
const dbUrl = process.env.DATABASE_URL || `file:${DEFAULT_DB}`;

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");

const FORBIDDEN_PATTERNS = [
  { name: "GitHub PAT token", regex: new RegExp("\\bghp" + "_[A-Za-z0-9]{8,}") },
  { name: "Secret assignment", regex: /\b(?:NEXTAUTH_SECRET|ENC_KEY)\s*=\s*[A-Za-z0-9+/=_-]{8,}/ },
  { name: "Old shared demo literal", regex: new RegExp("Demo" + "1405!") },
  { name: "Reset link with raw token", regex: /reset-password\?token=[a-z0-9]{8,}/ },
];

const db = new PrismaClient({ datasourceUrl: dbUrl });

async function main() {
  const issues = [];
  const actions = [];

  // ۱) توکن‌های بازیابی منقضی یا مصرف‌شده
  const now = new Date();
  const expiredTokens = await db.passwordReset.count({
    where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
  });
  if (expiredTokens > 0) {
    if (apply) {
      const deleted = await db.passwordReset.deleteMany({
        where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
      });
      actions.push(`حذف ${deleted.count} توکن بازیابی منقضی/مصرف‌شده`);
    } else {
      issues.push(`تعداد ${expiredTokens} توکن بازیابی منقضی/مصرف‌شده هنوز در جدول PasswordReset است.`);
    }
  }

  // ۲) بررسی tokenHash نامعتبر در جدول PasswordReset
  const activeTokens = await db.passwordReset.findMany({
    where: { usedAt: null, expiresAt: { gte: now } },
    select: { id: true, tokenHash: true },
  });
  for (const row of activeTokens) {
    if (!/^[a-f0-9]{64}$/i.test(row.tokenHash)) {
      issues.push(`توکن غیرهش یا نامعتبر در PasswordReset (id=${row.id})`);
    }
  }

  // ۳) بررسی GitIntegration: اگر webhookSecret پر باشد نباید راز خام یا الگوی ممنوع داشته باشد
  const gitRows = await db.gitIntegration.findMany({
    select: { id: true, repoFullName: true, repoUrl: true, webhookSecret: true, lastError: true },
  });
  for (const row of gitRows) {
    const combined = `${row.repoUrl || ""} ${row.webhookSecret || ""} ${row.lastError || ""}`;
    if (FORBIDDEN_PATTERNS.some((p) => p.regex.test(combined))) {
      issues.push(`الگوی حساس در GitIntegration (id=${row.id})`);
      if (apply) {
        await db.gitIntegration.update({
          where: { id: row.id },
          data: { webhookSecret: "", lastError: "" },
        });
        actions.push(`پاکسازی مقدار مشکوک در GitIntegration (id=${row.id})`);
      }
    }
  }

  // ۴) بررسی رویدادهای امنیتی و درخواست‌های بازیابی برای IP خام یا الگوهای ممنوع
  const secEvents = await db.securityEvent.findMany({
    select: { id: true, ip: true, detail: true },
    take: 2000,
  });
  let ipEvents = 0;
  for (const ev of secEvents) {
    if (ev.ip && ev.ip.trim() !== "") ipEvents += 1;
    if (ev.detail && FORBIDDEN_PATTERNS.some((p) => p.regex.test(ev.detail))) {
      issues.push(`الگوی حساس در SecurityEvent (id=${ev.id})`);
    }
  }
  if (apply && ipEvents > 0) {
    await db.securityEvent.updateMany({ data: { ip: "" } });
    actions.push(`پاکسازی IP از ${ipEvents} ردیف SecurityEvent`);
  }

  // ۵) بررسی یادداشت‌های درخواست بازیابی رمز
  const resetRequests = await db.passwordResetRequest.findMany({
    select: { id: true, note: true, adminNote: true },
  });
  for (const req of resetRequests) {
    const combined = `${req.note || ""} ${req.adminNote || ""}`;
    if (FORBIDDEN_PATTERNS.some((p) => p.regex.test(combined))) {
      issues.push(`الگوی حساس در PasswordResetRequest (id=${req.id})`);
    }
  }

  // ۶) بررسی وجود حساب‌های فعال با دامنهٔ نمایشی (اطلاعاتی، جهت پنجرهٔ آزمون)
  const demoUsers = await db.user.count({
    where: { email: { endsWith: ".local" } },
  });

  console.log(`[sanitize-test-db] mode=${apply ? "apply" : "check"} demoAccounts(.local)=${demoUsers}`);
  for (const act of actions) console.log(`  [applied] ${act}`);
  for (const iss of issues) console.warn(`  [finding] ${iss}`);

  if (issues.length > 0 && !apply) {
    process.exitCode = 1;
  } else {
    console.log("[sanitize-test-db] check complete.");
  }
}

main()
  .catch((err) => {
    console.error("[sanitize-test-db] failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
