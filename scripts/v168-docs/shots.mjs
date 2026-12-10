// اسکرین‌شات‌های v1.6.8 برای دو سند «راهنمای سامانه» و «معماری سورس»
// همهٔ تصاویر در scripts/report-assets/system-v168 ذخیره می‌شوند.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "http://127.0.0.1:3100";
const OUT = "/home/z/my-project/scripts/report-assets/system-v168";
fs.mkdirSync(OUT, { recursive: true });

const PID = "cmx7fpjqy0003oxlsuoxrgnpf"; // BDR-1001 فروشگاه آنلاین

const browser = await chromium.launch();

async function shot(page, name, opts = {}) {
  await page.waitForTimeout(1400);
  await page.screenshot({
    path: `${OUT}/${name}.png`,
    fullPage: Boolean(opts.fullPage),
  });
  console.log("shot", name);
}

async function login(ctx, email, password) {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(3500);
  return page;
}

// ---------- صفحات عمومی (بدون ورود) ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
  await shot(page, "01-forgot-password");
  await page.goto(`${BASE}/reset-password?token=INVALID-DEMO-TOKEN`, { waitUntil: "networkidle" });
  await shot(page, "02-reset-invalid");
  await ctx.close();
}

// ---------- مدیر سامانه / مدیر پروژه (مهدی) ----------
const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const dpage = await login(dctx, "dev@example.com", process.env.QA_DEV_PASSWORD ?? "");

await shot(dpage, "03-admin-settings");
await dpage.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await shot(dpage, "04-dashboard-full", { fullPage: true });

// ویزارد ساخت پروژه — مرحلهٔ ۱
await dpage.goto(`${BASE}/projects/new`, { waitUntil: "networkidle" });
await shot(dpage, "05-wizard-step1");
// ویزارد — حالت چندتیمی (بدون ثبت نهایی)
try {
  await dpage.fill("#p-name", "پروژهٔ نمونهٔ چندتیمی");
  await dpage.getByRole("button", { name: /مرحلهٔ بعد/ }).click();
  await dpage.waitForTimeout(900);
  await dpage.getByRole("button", { name: /چندتیمی/ }).click();
  await dpage.waitForTimeout(400);
  await dpage.fill('input[placeholder*="نام تیم جدید"]', "تیم طراحی محصول");
  await dpage.getByRole("button", { name: /افزودن تیم/ }).click();
  await dpage.waitForTimeout(900);
  await shot(dpage, "06-wizard-multiteam");
} catch (e) {
  console.log("wizard multiteam skipped:", e.message);
}

// تب‌های پروژهٔ فروشگاه آنلاین
const tabs = [
  ["calendar", "07-project-calendar", true],
  ["members", "08-members-tab", true],
  ["tasks", "09-project-tasks", false],
  ["documents", "10-project-documents", true],
];
for (const [tab, name, full] of tabs) {
  await dpage.goto(`${BASE}/projects/${PID}?tab=${tab}`, { waitUntil: "networkidle" });
  await shot(dpage, name, { fullPage: full });
}

// دیالوگ جزئیات وظیفه (اولین کارت)
try {
  const card = dpage.locator('[data-task-card], button[data-task-id], [role="button"][data-task-id]').first();
  if (await card.count()) {
    await card.click();
    await dpage.waitForTimeout(2000);
    await shot(dpage, "15-task-dialog");
  }
} catch (e) {
  console.log("task dialog skipped:", e.message);
}

// صندوق ورودی (فرم درخواست سریع)، صندوق درخواست‌ها، وظایف من، فهرست پروژه‌ها
await dpage.goto(`${BASE}/inbox`, { waitUntil: "networkidle" });
await shot(dpage, "11-inbox");
await dpage.goto(`${BASE}/requests`, { waitUntil: "networkidle" });
await shot(dpage, "12-requests");
await dpage.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
await shot(dpage, "13-my-tasks");
await dpage.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
await shot(dpage, "14-projects");
await dctx.close();

// ---------- پنل کارفرما (سارا) ----------
{
  const cctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const cpage = await login(cctx, "client@example.com", process.env.QA_CLIENT_PASSWORD ?? "");
  await cpage.goto(`${BASE}/client/projects/${PID}?tab=documents`, { waitUntil: "networkidle" });
  await cpage.waitForTimeout(800);
  // اگر تب با کلیک تغییر می‌کند
  try {
    const docTab = cpage.getByRole("tab", { name: /اسناد/ }).first();
    if (await docTab.count()) {
      await docTab.click();
      await cpage.waitForTimeout(1200);
    }
  } catch {}
  await shot(cpage, "16-client-docs");
  await cctx.close();
}

// ---------- عضو در انتظار تعیین نقش (الهام) ----------
{
  const ectx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const epage = await login(ectx, "elham@bidar.local", process.env.QA_DEMO_PASSWORD ?? "");
  await epage.goto(`${BASE}/pending-role?project=cmxbri7st002mnnr6f7v7v7mr`, { waitUntil: "networkidle" });
  await shot(epage, "17-pending-role");
  await ectx.close();
}

await browser.close();
console.log("ALL DONE");
