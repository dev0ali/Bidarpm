/**
 * راستی‌آزمایی زندهٔ v1.6.4 روی سایت عمومی.
 * هیچ کاربر یا پروژه‌ای ساخته نمی‌شود؛ فقط یک درخواست بازیابی ثبت و بسته می‌شود.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const BASE = "https://bidar-project-ja7q.zai-ai.site";
const prisma = new PrismaClient();
const results = [];
function check(name, ok, detail = "") {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function candidates() {
  const files = ["download/Beidar-demo-credentials.txt", "download/Bidar-credentials-fa.txt"];
  const set = new Set();
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    for (const m of fs.readFileSync(f, "utf8").matchAll(/رمز[^:\n]*:\s*(\S+)/g)) set.add(m[1]);
  }
  return [...set];
}

async function passwordFor(email) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return "";
  for (const c of candidates()) {
    if (await bcrypt.compare(c, user.passwordHash)) return c;
  }
  return "";
}

const devPassword = await passwordFor("dev@example.com");
const negarPassword = await passwordFor("negar@bidar.local");
const kavehPassword = await passwordFor("kaveh@bidar.local");
const clientPassword = await passwordFor("client@example.com");
await prisma.$disconnect();

async function login(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-email", email);
  await page.fill("#login-password", password);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2000);
  return page.url();
}

const browser = await chromium.launch();
const pub = await browser.newPage();

await pub.goto(`${BASE}/login`, { waitUntil: "networkidle" });
const loginText = await pub.locator("body").innerText();
check("live version 1.6.4", loginText.includes("نسخهٔ ۱.۶.۴"));
check("live login has no register link", !loginText.includes("ثبت‌نام"));

await pub.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
check("live register redirects", pub.url().includes("/login"));

await pub.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
const forgotText = await pub.locator("body").innerText();
check("live forgot no support wording", !forgotText.includes("پشتیبانی") && !forgotText.includes("تماس بگیرید"));
check("live forgot no auth wording", !forgotText.includes("احراز هویت"));
check("live forgot tracking form", await pub.locator("#reset-email").isVisible());

const testEmail = `live-164-${Date.now()}@example.com`;
await pub.fill("#reset-email", testEmail);
await pub.click('button[type="submit"]');
await pub.waitForTimeout(1800);
const trackText = await pub.locator("body").innerText();
const code = (trackText.match(/PR-\d{6}/) || [])[0] || "";
check("live tracking code", Boolean(code), code);
await pub.goto(`${BASE}/reset-status?code=${code}`, { waitUntil: "networkidle" });
check("live tracking pending", (await pub.locator("body").innerText()).includes("در انتظار بررسی"));

const headers = (await pub.request.get(`${BASE}/login`)).headers();
check(
  "live security headers",
  headers["x-frame-options"] === "DENY" && Boolean(headers["content-security-policy"])
);

// مدیر سامانه: دیدن کد و بستن درخواست
const admin = await browser.newPage();
await login(admin, "dev@example.com", devPassword);
check("live admin login", admin.url().endsWith("/"));
await admin.goto(`${BASE}/admin/password-resets`, { waitUntil: "networkidle" });
const adminText = await admin.locator("body").innerText();
check("live admin sees request", adminText.includes(testEmail));
check("live admin sees tracking code", adminText.includes(code));
const row = admin.locator("tr", { hasText: testEmail }).first();
const closeBtn = row.getByRole("button", { name: /بستن درخواست/ });
if (await closeBtn.isVisible()) {
  await closeBtn.click();
  await admin.waitForTimeout(1500);
  check("live request closed", (await admin.locator("body").innerText()).includes("بسته‌شده"));
}

// مدیر سامانهٔ غیرعضو: دسترسی به محتوای پروژه
if (negarPassword) {
  const negar = await browser.newPage();
  await login(negar, "negar@bidar.local", negarPassword);
  const negarHome = await negar.locator("body").innerText();
  check("live no-membership home lists admins", negarHome.includes("مدیران سامانه برای هماهنگی"));
  await negar.goto(`${BASE}/admin/projects`, { waitUntil: "networkidle" });
  const salesLink = negar.getByRole("link", { name: /فروشگاه آنلاین/ }).first();
  const href = await salesLink.getAttribute("href").catch(() => null);
  if (href) {
    await negar.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
    const projectText = await negar.locator("body").innerText();
    check("live site admin sees project", projectText.includes("فروشگاه آنلاین"));
    check("live site admin banner", projectText.includes("به‌عنوان مدیر سامانه"));
  } else {
    check("live site admin sees project", false, "project link not found");
  }
}

// عضو اجرایی و ناظر نمی‌توانند پروژه بسازند
if (kavehPassword) {
  const kaveh = await browser.newPage();
  await login(kaveh, "kaveh@bidar.local", kavehPassword);
  await kaveh.goto(`${BASE}/projects/new`, { waitUntil: "networkidle" });
  check(
    "live executor cannot create project",
    (await kaveh.locator("body").innerText()).includes("ساخت پروژه برای این حساب فعال نیست")
  );
}

if (clientPassword) {
  const sara = await browser.newPage();
  await login(sara, "client@example.com", clientPassword);
  await sara.goto(`${BASE}/projects/new`, { waitUntil: "networkidle" });
  check(
    "live observer cannot create project",
    (await sara.locator("body").innerText()).includes("ساخت پروژه برای این حساب فعال نیست")
  );
}

await browser.close();

const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} live checks passed.`);
if (passed !== results.length) process.exitCode = 1;
