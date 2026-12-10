#!/usr/bin/env node
/**
 * اسکن رازهای ممنوع در مخزن — v1.6.9 (BDR-169-02)
 *
 * این اسکریپت ابتدای `npm run build` اجرا می‌شود و در صورت یافتن هر یک از
 * الگوهای ممنوع، با exit code غیرصفر متوقف می‌شود تا رازها هرگز build/deploy نشوند.
 *
 * الگوهای ممنوع:
 *  - رمزهای قبلی حساب‌های نمایشی (تعویض‌شده در BDR-169-01)
 *  - مقدار واقعی کلیدهای محیطی: NEXTAUTH_SECRET=… و ENC_KEY=…
 *    (خطوط شامل process.env نادیده گرفته می‌شوند؛ مقداردهی متغیر محیطی در کد
 *    نشانگر راز نیست. مقدار حداقل ۸ کاراکتر باید داشته باشد.)
 *  - توکن بازیابی رمز در URL: reset-password?token=… (حروف کوچک، مطابق الگوی سند)
 *  - توکن GitHub: ghp_…
 *
 * موارد عمداً بررسی‌نشده:
 *  - فایل‌های dot-env (`.env*`): فایل‌های واقعی در .gitignore هستند و
 *    `.env.example` فقط placeholder دارد؛ این فایل‌ها اسکن نمی‌شوند.
 *  - پوشه‌های build/وابستگی/دیتابیس/خروجی گزارش‌ها و همین فایل اسکن.
 *
 * خروجی فقط مسیر و شمارهٔ خط و نام قاعده است؛ مقدار راز هرگز چاپ نمی‌شود.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SELF = "scripts/scan-secrets.mjs";

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".next",
  ".next-dev",
  ".git",
  ".zcode-site",
  ".zscripts",
  ".deploy-tmp",
  ".aistudio",
  ".cache",
  ".turbo",
  "coverage",
  "out",
  "build",
  "dist",
  "download",
  "upload",
  "skills",
  "tool-results",
  "runtime",
  "mini-services",
  "db",
  "prisma/backups",
  "scripts/report-assets",
]);

const EXCLUDED_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".pdf",
  ".zip", ".gz", ".tgz", ".tar", ".woff", ".woff2", ".ttf", ".otf",
  ".eot", ".mp4", ".webm", ".mp3", ".db", ".sqlite", ".tsbuildinfo",
]);

const MAX_FILE_BYTES = 2 * 1024 * 1024;

// نمونه‌های ممنوع با الحاق رشته ساخته می‌شوند تا خودِ این فایل الگو را نداشته باشد.
const FORBIDDEN = [
  { name: "رمز قبلی حساب dev", regex: new RegExp("gsGXjvOS" + "Bei2") },
  { name: "رمز قبلی حساب client", regex: new RegExp("Gq4YfIn" + "MAB4B") },
  { name: "رمز مشترک قبلی حساب‌های دمو", regex: new RegExp("Demo" + "1405!") },
  {
    name: "مقدار کلید محیطی (NEXTAUTH_SECRET/ENC_KEY)",
    regex: /\b(?:NEXTAUTH_SECRET|ENC_KEY)\s*=\s*["']?[A-Za-z0-9+/=_-]{8,}/,
    skipLine: (line) => line.includes("process.env"),
  },
  { name: "توکن بازیابی در URL", regex: /reset-password\?token=[a-z0-9]/ },
  { name: "توکن GitHub", regex: /\bghp_[a-zA-Z0-9]{8,}/ },
];

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" && entry.isDirectory()) continue;
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      const rel = path.relative(ROOT, path.join(dir, entry.name));
      if (EXCLUDED_DIRS.has(rel.split(path.sep).join("/"))) continue;
      walk(path.join(dir, entry.name), out);
      continue;
    }
    if (!entry.isFile() && !entry.isSymbolicLink()) continue;
    out.push(path.join(dir, entry.name));
  }
  return out;
}

function isBinary(buf) {
  const probe = buf.subarray(0, Math.min(buf.length, 8192));
  return probe.includes(0);
}

const files = walk(ROOT, []);
const findings = [];

for (const file of files) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  if (rel === SELF) continue;
  if (path.basename(file).startsWith(".env")) continue;
  if (EXCLUDED_EXT.has(path.extname(file).toLowerCase())) continue;

  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    continue;
  }
  if (stat.size > MAX_FILE_BYTES) continue;

  let content;
  try {
    const buf = fs.readFileSync(file);
    if (isBinary(buf)) continue;
    content = buf.toString("utf8");
  } catch {
    continue;
  }

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    for (const rule of FORBIDDEN) {
      if (rule.skipLine && rule.skipLine(lines[i])) continue;
      if (rule.regex.test(lines[i])) {
        findings.push(`${rel}:${i + 1}  [${rule.name}]`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error("[scan-secrets] راز ممنوع در مخزن پیدا شد؛ build متوقف می‌شود:");
  for (const finding of findings) {
    console.error(`  - ${finding}`);
  }
  process.exit(1);
}

console.log(`[scan-secrets] no forbidden secrets found (${files.length} files checked).`);
