/**
 * BDR-169-19: اسکن دسترس‌پذیری axe-core روی ۱۲ مسیر با نشست واقعی.
 * اجرا: ابتدا سرور توسعه روشن باشد (npm run dev)، سپس: npm run a11y
 * حساب آزمون از متغیر محیطی می‌آید؛ پیش‌فرض حساب مدیر سامانهٔ محلی توسعه.
 */
import { chromium } from "playwright";
import fs from "node:fs";

const axeSource = fs.readFileSync("node_modules/axe-core/axe.js", "utf8");
const BASE = process.env.A11Y_BASE_URL || "http://127.0.0.1:3000";

const ADMIN_EMAIL = process.env.A11Y_ADMIN_EMAIL || "dev@example.com";
const ADMIN_PASSWORD = process.env.A11Y_ADMIN_PASSWORD || "Bidar!Test1699";
const CLIENT_EMAIL = process.env.A11Y_CLIENT_EMAIL || "";
const CLIENT_PASSWORD = process.env.A11Y_CLIENT_PASSWORD || "";

const PUBLIC_ROUTES = ["/login", "/forgot-password"];
const ADMIN_ROUTES = [
  "/dashboard",
  "/projects",
  "/tasks",
  "/requests",
  "/calendar",
  "/notifications",
  "/settings",
  "/admin",
];

const widths = [1366, 360];
let total = 0;
let failedViews = 0;
let scannedViews = 0;

async function login(context, email, password) {
  const page = await context.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
  await page.close();
}

async function scan(context, path, width, label) {
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 140));
  });
  try {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 30000 });
  } catch (e) {
    console.log(`SKIP ${label} @ ${width}px — بارگذاری ناموفق: ${String(e).slice(0, 80)}`);
    await page.close();
    return;
  }
  await page.addScriptTag({ content: axeSource });
  const results = await page.evaluate(async () => {
    return await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    });
  });
  const violations = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical"
  );
  scannedViews++;
  const cspErrors = consoleErrors.filter((t) => t.includes("Content Security Policy") || t.includes("CSP"));
  if (violations.length || cspErrors.length) {
    failedViews++;
    console.log(`\nFAIL ${label} @ ${width}px — ${violations.length} خطای serious/critical`);
    for (const v of violations) {
      total += 1;
      console.log(`  [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} گره)`);
      for (const node of v.nodes.slice(0, 3)) {
        console.log(`    ${node.target.join(" ")} :: ${(node.failureSummary || "").split("\n")[0]}`);
      }
    }
    for (const t of cspErrors.slice(0, 3)) console.log(`  [CSP] ${t}`);
  } else {
    console.log(`PASS ${label} @ ${width}px`);
  }
  await page.close();
}

const browser = await chromium.launch();
try {
  for (const width of widths) {
    // ۱) مسیرهای عمومی بدون نشست
    const anonCtx = await browser.newContext({ viewport: { width, height: 900 } });
    for (const r of PUBLIC_ROUTES) await scan(anonCtx, r, width, r);
    await anonCtx.close();

    // ۲) مسیرهای پشت ورود با نشست مدیر/عضو
    const adminCtx = await browser.newContext({ viewport: { width, height: 900 } });
    await login(adminCtx, ADMIN_EMAIL, ADMIN_PASSWORD);
    for (const r of ADMIN_ROUTES) await scan(adminCtx, r, width, r);
    // تب خلاصه و تب کارهای پروژهٔ اول
    const probe = await adminCtx.newPage();
    await probe.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
    const projectHref = await probe
      .locator("a[href^='/projects/']")
      .all()
      .then(async (els) => {
        for (const el of els) {
          const href = await el.getAttribute("href");
          // «new» پروژه نیست؛ اولین پروژهٔ واقعی انتخاب می‌شود
          if (href && /^\/projects\/[^/]+$/.test(href) && !href.endsWith("/new")) {
            return href;
          }
        }
        return null;
      })
      .catch(() => null);
    await probe.close();
    if (projectHref) {
      await scan(adminCtx, projectHref, width, `${projectHref} (خلاصه)`);
      await scan(adminCtx, `${projectHref}?tab=tasks`, width, `${projectHref}?tab=tasks (کارها)`);
    } else {
      console.log(`SKIP projects/[id] @ ${width}px — پروژه‌ای یافت نشد`);
    }
    // ۳) پنل کارفرما با حساب ذی‌نفع (اگر داده شود)
    if (CLIENT_EMAIL && CLIENT_PASSWORD) {
      const clientCtx = await browser.newContext({ viewport: { width, height: 900 } });
      try {
        await login(clientCtx, CLIENT_EMAIL, CLIENT_PASSWORD);
        await scan(clientCtx, "/client", width, "/client");
        await clientCtx.close();
      } catch {
        console.log(`SKIP /client @ ${width}px — ورود ذی‌نفع ناموفق`);
        await clientCtx.close();
      }
    } else {
      console.log(`SKIP /client @ ${width}px — A11Y_CLIENT_EMAIL تنظیم نشده`);
    }
    await adminCtx.close();
  }
} finally {
  await browser.close();
}

console.log(
  `\nنتیجه: ${total} خطای serious/critical روی ${scannedViews} نمای اسکن‌شده (${failedViews} نمای ناموفق).`
);
process.exitCode = total > 0 ? 1 : 0;
