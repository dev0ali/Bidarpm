// BDR-169-64 (v1.6.9.8) — مرحلهٔ صفر: ممیزی نقش‌محور واقعی با Playwright.
//
// اجرا:
//   BIDAR_DEMO_PASSWORD=... node scripts/product-audit-v1698.mjs
//
// اعتبارنامه‌ها فقط از متغیر محیطی خوانده می‌شوند (BIDAR_ADMIN_PASSWORD،
// BIDAR_DEMO_PASSWORD و ایمیل نقش‌ها)؛ هیچ رمزی در لاگ، نام فایل، اسکرین‌شات
// یا گزارش JSON ذخیره نمی‌شود.
//
// خروجی: docs/product-audit-1.6.9.8/<role>/  (اسکرین‌شات‌ها + result.json)

import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "docs", "product-audit-1.6.9.8");

const BASE = (process.env.BIDAR_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const ADMIN_PASSWORD = process.env.BIDAR_ADMIN_PASSWORD || process.env.BIDAR_DEMO_PASSWORD || "";
const DEMO_PASSWORD = process.env.BIDAR_DEMO_PASSWORD || "";

// مرورگر Chrome نصب‌شدهٔ محیط (agent-browser) — بدون دانلود اضافی.
const CHROME_CANDIDATES = [
  process.env.BIDAR_CHROME_PATH,
  ...fs
    .readdirSync(path.join(process.env.HOME || "/home/z", ".agent-browser/browsers"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith("chrome-"))
    .map((d) => path.join(process.env.HOME || "/home/z", ".agent-browser/browsers", d.name, "chrome")),
];
const CHROME_PATH = CHROME_CANDIDATES.find(Boolean);

const ROLES = [
  {
    key: "site-admin",
    title: "مدیر سامانه",
    email: process.env.BIDAR_ADMIN_EMAIL || "dev@example.com",
    password: ADMIN_PASSWORD,
    paths: ["/dashboard", "/projects", "/tasks", "/requests", "/calendar", "/people", "/settings", "/admin", "/admin/users", "/admin/projects"],
    expectLogin: true,
    expectHome: "/dashboard",
  },
  {
    key: "project-manager",
    title: "مدیر پروژه",
    email: process.env.BIDAR_PM_EMAIL || "client@example.com",
    password: DEMO_PASSWORD,
    paths: ["/dashboard", "/projects", "/tasks", "/requests", "/calendar", "/people", "/settings"],
    expectLogin: true,
    expectHome: "/dashboard",
  },
  {
    key: "executor",
    title: "مجری",
    email: process.env.BIDAR_EXECUTOR_EMAIL || "reza@bidar.local",
    password: DEMO_PASSWORD,
    paths: ["/dashboard", "/projects", "/tasks", "/requests", "/calendar", "/people", "/settings"],
    expectLogin: true,
    expectHome: "/dashboard",
  },
  {
    key: "observer",
    title: "ناظر",
    email: process.env.BIDAR_OBSERVER_EMAIL || "neda@bidar.local",
    password: DEMO_PASSWORD,
    paths: ["/dashboard", "/projects", "/tasks", "/requests", "/calendar", "/people", "/settings"],
    expectLogin: true,
    expectHome: "/dashboard",
  },
  {
    key: "non-member-admin",
    title: "مدیر سامانهٔ غیرعضو",
    email: process.env.BIDAR_NONMEMBER_ADMIN_EMAIL || "negar@bidar.local",
    password: DEMO_PASSWORD,
    paths: ["/admin", "/admin/users", "/admin/projects", "/projects", "/dashboard"],
    expectLogin: true,
    expectHome: "/dashboard",
  },
  {
    key: "stakeholder",
    title: "کارفرما / ذی‌نفع",
    email: process.env.BIDAR_STAKEHOLDER_EMAIL || "arash@bidar.local",
    password: DEMO_PASSWORD,
    paths: ["/client"],
    expectLogin: true,
    expectHome: "/client",
    alsoTry: [
      { path: "/dashboard", expectPrefix: "/client" },
      { path: "/projects", expectPrefix: null },
    ],
    /** BDR-169-73 §2: نمای پروژهٔ کارفرما + تلاش برای مسیر داخلی پروژه. */
    projectBoundary: true,
  },
  {
    key: "suspended",
    title: "حساب تعلیق‌شده",
    email: process.env.BIDAR_SUSPENDED_EMAIL || "amir@bidar.local",
    password: DEMO_PASSWORD,
    paths: [],
    expectLogin: false,
  },
];

async function login(page, email, password) {
  // منتظر بارگذاری کامل و hydration می‌مانیم تا کلیک، فرم را از مسیر JS بفرستد
  // (کلیک پیش از hydration باعث submit پیش‌فرض مرورگر و ماندن روی /login می‌شود).
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForSelector('button[type="submit"]:not([disabled])', { timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  // یا هدایت به خانهٔ نقش اتفاق می‌افتد یا پیام خطای فرم می‌آید.
  await Promise.race([
    page
      .waitForURL((u) => !String(u).includes("/login") && !String(u).includes("/auth-error"), {
        timeout: 30000,
      })
      .catch(() => {}),
    page.waitForSelector("#login-error", { timeout: 30000 }).catch(() => {}),
  ]);
  await page.waitForTimeout(1500);
}

async function main() {
  if (!CHROME_PATH) {
    console.error("Chrome executable پیدا نشد؛ BIDAR_CHROME_PATH را تنظیم کنید.");
    process.exit(1);
  }
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });
  console.log(`ممیزی v1.6.9.8 شروع شد — مرورگر: ${path.basename(path.dirname(CHROME_PATH))}`);
  const summary = [];

  for (const role of ROLES) {
    const roleDir = path.join(OUT_DIR, role.key);
    fs.mkdirSync(roleDir, { recursive: true });
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await context.newPage();
    const result = {
      role: role.key,
      title: role.title,
      email: role.email,
      loginOk: null,
      homePath: null,
      screenshots: [],
      findings: [],
    };

    try {
      await login(page, role.email, role.password);
      const url = new URL(page.url());
      const isLogin = url.pathname === "/login" || url.pathname === "/auth-error";
      result.loginOk = !isLogin;

      if (role.expectLogin && !result.loginOk) {
        result.findings.push("ورود ناموفق بود (انتظار: موفق) — اجرای بقیهٔ نقش متوقف شد.");
        summary.push(result);
        continue;
      }
      if (!role.expectLogin) {
        if (isLogin) {
          result.findings.push("ورود حساب تعلیق‌شده درست رد شد و روی صفحهٔ ورود ماند.");
        } else {
          result.findings.push("هشدار: حساب تعلیق‌شده وارد شد یا هدایت شد!");
        }
        summary.push(result);
        continue;
      }

      result.homePath = url.pathname;
      if (role.expectHome && url.pathname !== role.expectHome) {
        result.findings.push(`خانهٔ نقش ${role.expectHome} بود اما به ${url.pathname} رفت.`);
      } else if (role.expectHome) {
        result.findings.push(`خانهٔ نقش درست است: ${url.pathname}`);
      }

      for (const p of role.paths) {
        if (p === "/dashboard" && role.key === "stakeholder") continue; // خانه خودش /client است
        try {
          await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded", timeout: 45000 });
          await page.waitForTimeout(1200);
          const shot = `${role.key}-${p.replace(/\//g, "-").replace(/^-/, "") || "root"}.png`;
          await page.screenshot({ path: path.join(roleDir, shot), fullPage: false });
          result.screenshots.push({ path: p, file: shot, finalUrl: new URL(page.url()).pathname });
        } catch (err) {
          result.findings.push(`مسیر ${p} خطا داد: ${err.message?.slice(0, 120)}`);
        }
      }

      for (const attempt of role.alsoTry ?? []) {
        await page.goto(`${BASE}${attempt.path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.waitForTimeout(1200);
        const finalPath = new URL(page.url()).pathname;
        if (attempt.expectPrefix && finalPath.startsWith(attempt.expectPrefix)) {
          result.findings.push(`دسترسی ${attempt.path} درست محدود شد → ${finalPath}`);
        } else if (attempt.expectPrefix) {
          result.findings.push(`هشدار: ${attempt.path} به ${finalPath} رفت (انتظار ${attempt.expectPrefix}).`);
        } else {
          result.findings.push(`دسترسی ${attempt.path} → ${finalPath}`);
        }
        const shot = `${role.key}-try${attempt.path.replace(/\//g, "-").replace(/^-/, "")}.png`;
        await page.screenshot({ path: path.join(roleDir, shot) });
        result.screenshots.push({ path: attempt.path, file: shot, finalUrl: finalPath });
      }

      // BDR-169-73 §2: نمای پروژهٔ کارفرما و مرز مسیر داخلی پروژه.
      if (role.projectBoundary) {
        // استخراج لینک از خانهٔ کارفرما انجام می‌شود، نه از صفحهٔ تلاش قبلی.
        await page.goto(`${BASE}/client`, { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.waitForTimeout(1500);
        const clientProjectHref = await page
          .locator('a[href^="/client/projects/"]')
          .first()
          .getAttribute("href")
          .catch(() => null);
        if (clientProjectHref) {
          await page.goto(`${BASE}${clientProjectHref}`, { waitUntil: "domcontentloaded", timeout: 45000 });
          await page.waitForTimeout(1200);
          await page.screenshot({ path: path.join(roleDir, "stakeholder-client-project.png") });
          result.screenshots.push({
            path: clientProjectHref,
            file: "stakeholder-client-project.png",
            finalUrl: new URL(page.url()).pathname,
          });
          result.findings.push(`نمای کارفرما پروژه رندر شد: ${new URL(page.url()).pathname}`);

          // تلاش برای مسیر داخلی همان پروژه — باید به نمای کارفرما هدایت شود.
          const internalId = clientProjectHref.replace("/client/projects/", "");
          await page.goto(`${BASE}/projects/${internalId}`, { waitUntil: "domcontentloaded", timeout: 45000 });
          await page.waitForTimeout(1200);
          const after = new URL(page.url()).pathname;
          if (after.startsWith("/client/projects/")) {
            result.findings.push(`مسیر داخلی /projects/[id] درست به نمای کارفرما هدایت شد → ${after}`);
          } else {
            result.findings.push(`هشدار: /projects/${internalId} به ${after} رفت.`);
          }
          await page.screenshot({ path: path.join(roleDir, "stakeholder-try-internal-project.png") });
          result.screenshots.push({ path: `/projects/${internalId}`, file: "stakeholder-try-internal-project.png", finalUrl: after });
        } else {
          result.findings.push("لینک پروژه‌ای در پنل کارفرما یافت نشد (پروژهٔ عضویت خالی است؟)");
        }
      }

      // محتوای صفحهٔ خانه برای بررسی واژگان ممنوع پنل کارفرما.
      if (role.key === "stakeholder") {
        // بررسی روی خانهٔ کارفرما انجام شود، نه صفحهٔ پروژه.
        await page.goto(`${BASE}/client`, { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.waitForTimeout(1200);
        const banned = ["بک‌لاگ", "تیم پروژه", "مجری", "نیازمند اصلاح", "وظیفه", "گزارش روزانه"];
        // فقط متن قابل‌مشاهدهٔ DOM بررسی می‌شود؛ payload سریال‌شدهٔ RSC داخل تگ‌های
        // script بخشی از پروتکل انتقال است و به کاربر نمایش داده نمی‌شود.
        const visibleWords = await page.evaluate(() => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          const chunks = [];
          let node;
          while ((node = walker.nextNode())) chunks.push(node.textContent || "");
          return chunks.join(" ");
        });
        const found = banned.filter((w) => visibleWords.includes(w));
        if (found.length > 0) {
          result.findings.push(`هشدار: واژه‌های داخلی در پنل کارفرما دیده شد: ${found.join("، ")}`);
        } else {
          result.findings.push("پنل کارفرما هیچ واژهٔ داخلی ممنوع در متن قابل‌مشاهده نشان نداد.");
        }
      }
    } catch (err) {
      result.findings.push(`خطای غیرمنتظره: ${err.message?.slice(0, 160)}`);
    } finally {
      fs.writeFileSync(path.join(roleDir, "result.json"), JSON.stringify(result, null, 2));
      console.log(
        `${result.loginOk === true ? "OK " : result.loginOk === false ? "DENY" : "?  "} ${role.key} — ${result.screenshots.length} اسکرین‌شات`
      );
      await context.close();
    }
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "summary.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), base: BASE, roles: summary }, null, 2)
  );
  console.log(`\nخروجی در ${OUT_DIR} ذخیره شد.`);
  await browser.close();
}

main().catch((err) => {
  console.error("audit خطا خورد:", err?.message || err);
  process.exit(1);
});
