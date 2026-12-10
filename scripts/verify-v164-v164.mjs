/**
 * راستی‌آزمایی v1.6.4 — حذف ثبت‌نام، رمز موقت، دسترسی مدیر سامانه،
 * گارد ساخت پروژه، افزودن عضو و پیگیری بازیابی.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const BASE = "http://127.0.0.1:3000";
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

async function findPassword(user) {
  for (const c of candidates()) {
    if (await bcrypt.compare(c, user.passwordHash)) return c;
  }
  return "";
}

async function login(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-email", email);
  await page.fill("#login-password", password);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(1800);
  return page.url();
}

const ts = Date.now();
const dev = await prisma.user.findUnique({ where: { email: "dev@example.com" } });
const sales = await prisma.project.findFirst({ where: { name: "فروشگاه آنلاین" } });
const devPassword = await findPassword(dev);
const client = await prisma.user.findUnique({ where: { email: "client@example.com" } });
const clientPassword = await findPassword(client);
const negar = await prisma.user.findUnique({ where: { email: "negar@bidar.local" } });
const negarPassword = await findPassword(negar);
if (!devPassword || !clientPassword || !negarPassword) {
  throw new Error("demo password not found");
}

const testPassword = "Test-164-Pass";
const testHash = await bcrypt.hash(testPassword, 12);
const testProject = await prisma.project.create({
  data: {
    name: `پروژهٔ آزمایشی ۱۶۴ ${ts}`,
    code: `T164-${ts}`,
    status: "ACTIVE",
    ownerId: dev.id,
  },
});
const testTask = await prisma.task.create({
  data: {
    projectId: testProject.id,
    title: "کار آزمایشی ۱۶۴",
    status: "TODO",
    createdByUserId: dev.id,
  },
});

async function makeUser(role) {
  const email = `v164-${role.toLowerCase()}-${ts}@example.com`;
  const user = await prisma.user.create({
    data: {
      email,
      name: `کاربر ${role}`,
      passwordHash: testHash,
      username: `u${ts}${role.toLowerCase()}`,
      accountStatus: "ACTIVE",
      globalRole: "MEMBER",
    },
  });
  await prisma.projectMember.create({
    data: {
      projectId: testProject.id,
      userId: user.id,
      role,
      isActive: true,
      addedById: dev.id,
    },
  });
  return user;
}

const executor = await makeUser("EXECUTOR");
const observer = await makeUser("OBSERVER");
const pm = await makeUser("PROJECT_MANAGER");

const browser = await chromium.launch();

// ---------- عمومی ----------
const pub = await browser.newPage();
await pub.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
check("public register redirects to login", pub.url().includes("/login"));

await pub.goto(`${BASE}/login`, { waitUntil: "networkidle" });
const loginText = await pub.locator("body").innerText();
check("login has no register link", !loginText.includes("ثبت‌نام"));
check("login explains admin-created accounts", loginText.includes("مدیر سامانه"));

await pub.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
const forgotText = await pub.locator("body").innerText();
check("forgot has no support/contact wording", !forgotText.includes("پشتیبانی") && !forgotText.includes("تماس بگیرید"));
check("forgot has no authentication wording", !forgotText.includes("احراز هویت"));
check("forgot has tracking form", await pub.locator("#reset-email").isVisible());

await pub.fill("#reset-email", `v164-track-${ts}@example.com`);
await pub.click('button[type="submit"]');
await pub.waitForTimeout(1500);
const trackText = await pub.locator("body").innerText();
const code = (trackText.match(/PR-\d{6}/) || [])[0] || "";
check("forgot returns tracking code", Boolean(code), code);

await pub.goto(`${BASE}/reset-status?code=${code}`, { waitUntil: "networkidle" });
check("tracking page shows pending", (await pub.locator("body").innerText()).includes("در انتظار بررسی"));
await pub.goto(`${BASE}/reset-status?code=PR-000000`, { waitUntil: "networkidle" });
check("tracking unknown code is generic", (await pub.locator("body").innerText()).includes("معتبر نیست"));

const headersResponse = await pub.request.get(`${BASE}/login`);
const headers = headersResponse.headers();
check(
  "security headers present",
  headers["x-frame-options"] === "DENY" && Boolean(headers["content-security-policy"])
);

// ---------- خانهٔ بدون عضویت و دسترسی مدیر سامانه ----------
const negarPage = await browser.newPage();
await login(negarPage, "negar@bidar.local", negarPassword);
const negarHome = await negarPage.locator("body").innerText();
check("no-membership home lists site admins", negarHome.includes("مدیران سامانه برای هماهنگی"));
check("no-membership home shows admin name", negarHome.includes("مهدی کاظمی"));

await negarPage.goto(`${BASE}/projects/${testProject.id}`, { waitUntil: "networkidle" });
const projectText = await negarPage.locator("body").innerText();
check("site admin sees project content", projectText.includes("کار آزمایشی ۱۶۴"));
check("site admin sees access banner", projectText.includes("به‌عنوان مدیر سامانه"));

await negarPage.goto(`${BASE}/admin/audit`, { waitUntil: "networkidle" });
const auditText = await negarPage.locator("body").innerText();
check(
  "site admin project access is audited",
  auditText.includes("SITE_ADMIN_PROJECT_ACCESS") || auditText.includes("دسترسی مدیر سامانه")
);

// ---------- گارد ساخت پروژه ----------
for (const [user, label, allowed] of [
  [executor, "executor", false],
  [observer, "observer", false],
  [pm, "project manager", true],
]) {
  const p = await browser.newPage();
  await login(p, user.email, testPassword);
  await p.goto(`${BASE}/projects/new`, { waitUntil: "networkidle" });
  const text = await p.locator("body").innerText();
  check(
    `${label} project creation ${allowed ? "allowed" : "blocked"}`,
    allowed
      ? text.includes("ساخت پروژهٔ جدید") && !text.includes("ساخت پروژه برای این حساب فعال نیست")
      : text.includes("ساخت پروژه برای این حساب فعال نیست")
  );
}

// ---------- افزودن عضو فقط مدیر پروژه ----------
const obsPage = await browser.newPage();
await login(obsPage, "client@example.com", clientPassword);
await obsPage.goto(`${BASE}/projects/${sales.id}?tab=members`, { waitUntil: "networkidle" });
check(
  "observer cannot see add-member action",
  !(await obsPage.locator("body").innerText()).includes("افزودن عضو")
);

const pmPage = await browser.newPage();
await login(pmPage, "dev@example.com", devPassword);
await pmPage.goto(`${BASE}/projects/${sales.id}?tab=members`, { waitUntil: "networkidle" });
check(
  "project manager sees add-member action",
  (await pmPage.locator("body").innerText()).includes("افزودن عضو")
);

await browser.close();

// پاک‌سازی
await prisma.passwordResetRequest.deleteMany({ where: { email: { startsWith: "v164-track-" } } });
await prisma.project.delete({ where: { id: testProject.id } });
for (const u of [executor, observer, pm]) {
  await prisma.passwordReset.deleteMany({ where: { userId: u.id } });
  await prisma.user.delete({ where: { id: u.id } });
}
await prisma.$disconnect();

const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed.`);
if (passed !== results.length) process.exitCode = 1;
