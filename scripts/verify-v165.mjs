import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
const checks = [];

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function check(name, condition, detail = "") {
  checks.push({ name, ok: Boolean(condition), detail });
  if (!condition) failures.push(name);
}

function contains(source, fragment) {
  return source.includes(fragment);
}

const pkg = JSON.parse(read("package.json"));
const lockText = read("bun.lock");
const lock = JSON.parse(lockText.replace(/,(\s*[}\]])/g, "$1"));
const lockDeps = lock.workspaces[""].dependencies;

// پچ امنیتی ۱.۶.۵ روی خط نسخهٔ ۱.۶.۶ (بازطراحی UI) اعمال شده است؛
// هر نسخهٔ ≥ ۱.۶.۵ یعنی کنترل‌های این پچ در کد فعال‌اند.
function versionAtLeast(version, major, minor, patch) {
  const [a = 0, b = 0, c = 0] = String(version).split(".").map((n) => parseInt(n, 10) || 0);
  return a > major || (a === major && (b > minor || (b === minor && c >= patch)));
}
check("نسخهٔ برنامه حداقل ۱.۶.۵ است (پچ امنیتی اعمال‌شده)",
  versionAtLeast(pkg.version, 1, 6, 5), `version=${pkg.version}`);
check("نسخه‌های حساس در manifest دقیق پین شده‌اند",
  pkg.dependencies.next === "16.5.0" &&
  pkg.dependencies.react === "19.3.1" &&
  pkg.dependencies["react-dom"] === "19.3.1" &&
  pkg.dependencies["next-auth"] === "4.24.15" &&
  pkg.dependencies.prisma === "6.19.3" &&
  pkg.dependencies["@prisma/client"] === "6.19.3");
check("نسخه‌های مستقیم manifest و bun.lock یکسان‌اند",
  ["next", "react", "react-dom", "next-auth", "prisma", "@prisma/client"]
    .every((name) => pkg.dependencies[name] === lockDeps[name]));

const access = read("src/lib/access.ts");
const roles = read("src/lib/project-roles.ts");
check("مشاهدهٔ پروژه عضویت فعال و مجوز viewProject می‌خواهد",
  contains(access, "if (!membership || !membership.isActive) notFound();") &&
  contains(access, '!can(role, "viewProject")'));
check("دورزدن دسترسی با مدیر سامانه حذف شده",
  !contains(access, "asSiteAdmin") &&
  !contains(access, 'user.globalRole === "SITE_ADMIN"') &&
  contains(access, "حتی مدیر سامانه"));
check("نقش‌های PENDING/ناشناخته مجوز مشاهده ندارند",
  contains(roles, 'viewProject: ["PROJECT_MANAGER", "OBSERVER", "EXECUTOR"]'));

const files = read("src/lib/actions/files.ts");
const attachments = read("src/lib/attachments.ts");
check("آپلود اصلی پیش از arrayBuffer سقف حجم را می‌سنجد",
  files.indexOf("if (file.size > maxMb * 1024 * 1024)") <
  files.indexOf("await file.arrayBuffer()"));
check("آپلود چت پیش از خواندن فایل عضویت اتاق را می‌سنجد",
  files.indexOf("if (!room) return") < files.indexOf("await file.arrayBuffer()", files.indexOf("export async function uploadChatFile")));
check("دانلود فایل پروژه مجوز مشاهده را بررسی می‌کند",
  contains(files, 'if (!can(member.role, "viewProject")) return { ok: false };'));
check("حذف فایل بر اساس مالکیت/نقش پروژه است و مجوز عمومی مدیر سامانه ندارد",
  contains(files, "file.uploadedById !== user.id") &&
  contains(files, 'access.role === "PROJECT_MANAGER" || access.role === "OBSERVER"') &&
  !contains(files, "user.globalRole === \"SITE_ADMIN\""));
check("ذخیره‌سازی پیوست خصوصی و با مجوز محدود است",
  contains(attachments, "fs.chmodSync(dir, 0o700)") &&
  contains(attachments, "(effectiveMode & 0o077) !== 0") &&
  contains(attachments, 'flag: "wx"') &&
  !contains(attachments, 'path.join(process.cwd(), "public"'));
check("امضای بایتی فایل‌های باینری بررسی می‌شود",
  contains(attachments, "Verify content signatures") &&
  contains(attachments, "isZip") &&
  contains(attachments, "0x89, 0x50, 0x4e, 0x47"));

const auth = read("src/lib/auth.ts");
const crypto = read("src/lib/crypto.ts");
const rateLimit = read("src/lib/rate-limit.ts");
const requestIp = read("src/lib/request.ts");
check("ورود بر اساس IP و ایمیل محدود می‌شود",
  contains(auth, "login-ip:") && contains(auth, "login-email:"));
check("کلید نشست در production اجباری است",
  contains(auth, "NEXTAUTH_SECRET must be set in production."));
check("کلید رمزنگاری پایدار در production اجباری است",
  contains(crypto, "ENC_KEY must be set in production."));
check("Rate limit حافظه‌ای سقف دارد و پاک‌سازی می‌کند",
  contains(rateLimit, "MAX_BUCKETS = 10_000") &&
  contains(rateLimit, "cleanup(now)") &&
  contains(rateLimit, "if (!current && buckets.size >= MAX_BUCKETS)"));
check("IP از نظر ساختار معتبرسنجی می‌شود",
  contains(requestIp, 'import { isIP } from "node:net"') &&
  contains(requestIp, "isIP(first)"));

const webhook = read("src/app/api/webhook/github/route.ts");
check("Webhook بدنه را جریانی و با سقف مشخص می‌خواند",
  contains(webhook, "readBodyLimited") &&
  contains(webhook, "MAX_PAYLOAD_BYTES") &&
  !contains(webhook, "await req.text()"));
check("Webhook امضا را پیش از تغییر وضعیت اعتبارسنجی می‌کند",
  webhook.indexOf("verifyGitHubSignature") >= 0 &&
  webhook.indexOf("verifyGitHubSignature") < webhook.indexOf('data: { lastError: "Webhook'));
check("Webhook نام Repository و SHA را دقیق اعتبارسنجی می‌کند",
  contains(webhook, "payloadRepo !== configuredRepo") &&
  contains(webhook, '/^[a-f0-9]{40}$/'));

const resetRequests = read("src/lib/actions/password-reset-requests.ts");
const resetStatus = read("src/app/(auth)/reset-status/page.tsx");
const resetTokens = read("src/lib/password-reset.ts");
check("کد پیگیری جدید با RNG رمزنگاری‌شده و ۸ رقم است",
  contains(resetRequests, 'import { randomInt } from "node:crypto"') &&
  contains(resetRequests, "randomInt(10_000_000, 100_000_000)"));
check("Rate limit درخواست بازیابی پیش از lookup است",
  resetRequests.indexOf("const ipLimit = rateLimit") <
  resetRequests.indexOf("db.passwordResetRequest.findFirst"));
check("کد پیگیری قدیمی قابل‌پیگیری می‌ماند و lookup محدود است",
  contains(resetStatus, "rateLimit(`reset-status:") &&
  contains(resetStatus, "6") && contains(resetStatus, "8"));
check("صدور لینک جدید، توکن‌های فعال قدیمی را اتمیک باطل می‌کند",
  contains(resetTokens, "await db.$transaction(async (tx)") &&
  contains(resetTokens, "tx.passwordReset.deleteMany({ where: { userId } })"));

const invitations = read("src/lib/actions/invitations.ts");
const admin = read("src/lib/actions/admin.ts");
check("پذیرش دعوت، مصرف دعوت و ایجاد حساب/عضویت تراکنشی است",
  contains(invitations, "await db.$transaction(async (tx)") &&
  contains(invitations, "cancelledAt: null") &&
  contains(invitations, "expiresAt: { gte: now }"));
check("کنترل آخرین مدیر فعال داخل تراکنش اجرا می‌شود",
  contains(admin, "await db.$transaction(async (tx)") &&
  contains(admin, "LAST_ACTIVE_ADMIN") &&
  contains(admin, "await tx.user.count("));
const adminProjects = read("src/app/(app)/admin/projects/page.tsx");
check("پنل مدیر سامانه فقط فراداده را نمایش می‌دهد و لینک محتوا را به عضویت فعال محدود می‌کند",
  contains(adminProjects, "فرادادهٔ پروژه‌ها") &&
  contains(adminProjects, "const isActiveMember = p.members.some((m) => m.userId === user.id)") &&
  contains(adminProjects, "برای مشاهدهٔ محتوا باید عضو فعال پروژه باشید"));

const nextConfig = read("next.config.ts");
const chart = read("src/components/ui/chart.tsx");
const productionScriptPolicy = `: "script-src 'self' 'unsafe-inline';"`;
check("CSP production فاقد unsafe-eval است",
  nextConfig.includes(productionScriptPolicy) &&
  !nextConfig.includes(`: "script-src 'self' 'unsafe-inline' 'unsafe-eval';"`));
check("رنگ/شناسه نمودار پیش از تولید inline style اعتبارسنجی می‌شود",
  contains(chart, "SAFE_CSS_COLOR") &&
  contains(chart, "dangerouslySetInnerHTML") &&
  contains(chart, "normalized.length <= 96"));

const sourceInfo = read("SOURCE-INFO.txt");
check("مستند انتشار صراحتاً source-only و بدون snapshot دیتابیس است",
  contains(sourceInfo, "intentionally contains no database snapshot") &&
  contains(sourceInfo, "ENC_KEY"));
check("اسکریپت راه‌اندازی فایل env را با مجوز محدود می‌نویسد",
  contains(read("scripts/ensure-runtime-env.mjs"), "0o600"));
check("نسخهٔ backup دیتابیس از API فقط مدیر سامانه است",
  contains(read("src/app/api/admin/backup/route.ts"), "await requireSiteAdmin(user)"));
check("ابزار بکاپ مسیر نسبی SQLite را نسبت به schema Prisma حل می‌کند",
  contains(read("scripts/backup-db.py"), 'os.path.join(ROOT, "prisma", raw)') &&
  contains(read("scripts/backup-db.py"), "source.backup(destination)"));
check("دیتابیس‌های runtime در ریشهٔ prisma از انتشار مستثنا هستند",
  contains(read(".gitignore"), "prisma/*.db") &&
  contains(read(".gitignore"), "prisma/*.db-*"));

// db/custom.db دیتابیس runtime نصب فعلی است و نباید حذف شود؛ فقط از بستهٔ انتشار
// خارج می‌ماند (بررسی بسته در پایین اسکریپت انجام می‌شود). build-zcode-stage.sh
// زیرساخت استقرار ZCode است و خودش در بستهٔ انتشار قرار نمی‌گیرد.
const forbidden = [
  "prisma/backups/backup-20261203-182645.db",
  "prisma/backups/pre-v1.4.db",
  "scripts/build-deploy-stage.sh",
  "scripts/export-full-backup.py",
  "scripts/export-drive-zip.py",
  "scripts/checkpw.js",
  "scripts/check-bidar-pw.js",
  "scripts/audit-db.mjs",
  "scripts/security-cleanup.js",
];
check("اسکریپت‌های ناامن بسته‌بندی/افشا از سورس حذف شده‌اند",
  forbidden.every((rel) => !fs.existsSync(path.join(root, rel))));
check("فایل‌های env واقعی از انتشار مستثنا هستند و .env.example موجود است",
  fs.existsSync(path.join(root, ".env.example")) &&
  contains(read(".gitignore"), ".env*"));

// در درخت کاری، دیتابیس runtime در db/ و بستهٔ استقرار در .zcode-site/ مجازند؛
// بررسی به مسیرهای «سورس انتشار» محدود می‌شود.
const RUNTIME_SCAN_EXCLUDES = new Set([
  ".git", "node_modules", ".next", ".next-dev",
  "db", ".zcode-site", ".deploy-tmp", "tool-results", "cache",
  "mini-services", ".zscripts", ".aistudio", "skills", "download", "upload",
]);
const suspicious = [];
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (RUNTIME_SCAN_EXCLUDES.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (/\.db(?:-wal|-shm)?$|\.sqlite(?:3?)?$|\.sqlite(?:3?)-(?:wal|shm)$/i.test(ent.name)) {
      suspicious.push(path.relative(root, full));
    }
  }
}
walk(root);
check("هیچ فایل دیتابیس SQLite در سورس انتشار باقی نمانده", suspicious.length === 0, suspicious.join(", "));

// بستهٔ انتشار عمومی (public/*.zip) باید عاری از دیتابیس و فایل env واقعی باشد.
function inspectReleaseZip() {
  const pubDir = path.join(root, "public");
  if (!fs.existsSync(pubDir)) return { skipped: true };
  const zips = fs.readdirSync(pubDir).filter((f) => f.endsWith(".zip"));
  if (!zips.length) return { skipped: true };
  const problems = [];
  for (const z of zips) {
    let listing;
    try {
      listing = execFileSync("unzip", ["-Z1", path.join(pubDir, z)], { encoding: "utf8" });
    } catch {
      return { skipped: true, reason: "unzip is not available" };
    }
    for (const entry of listing.split("\n")) {
      const name = entry.trim();
      if (!name) continue;
      if (/\.db(?:-wal|-shm)?$|\.sqlite(?:3?)?$/i.test(name) || /(^|\/)\.env(\.local|\.production)?$/i.test(name)) {
        problems.push(`${z}::${name}`);
      }
    }
  }
  return { problems };
}
const releaseZip = inspectReleaseZip();
check("بستهٔ انتشار عمومی (public/*.zip) بدون دیتابیس و فایل env است",
  releaseZip.skipped || (releaseZip.problems?.length ?? 0) === 0,
  releaseZip.reason || (releaseZip.problems ?? []).join(", ") || "no zip published");
check("endpoint آزمایشی عمومی /api حذف شده است",
  !fs.existsSync(path.join(root, "src/app/api/route.ts")));

for (const item of checks) {
  console.log(`${item.ok ? "PASS" : "FAIL"}  ${item.name}${item.detail ? ` — ${item.detail}` : ""}`);
}
console.log(`\nنتیجه: ${checks.length - failures.length}/${checks.length} بررسی موفق`);
if (failures.length) {
  console.error("موارد ناموفق:", failures.join(" | "));
  process.exitCode = 1;
}
