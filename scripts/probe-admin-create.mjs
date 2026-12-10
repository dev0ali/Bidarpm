import { chromium } from "playwright";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const BASE = "http://127.0.0.1:3000";
const email = `v164-${Date.now()}@example.com`;
const newPassword = "New-Pass-164";

function candidates() {
  const files = ["download/Beidar-demo-credentials.txt", "download/Bidar-credentials-fa.txt"];
  const set = new Set();
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    for (const m of fs.readFileSync(f, "utf8").matchAll(/رمز[^:\n]*:\s*(\S+)/g)) set.add(m[1]);
  }
  return [...set];
}

const dev = await prisma.user.findUnique({ where: { email: "dev@example.com" } });
let password = "";
for (const c of candidates()) {
  if (await bcrypt.compare(c, dev.passwordHash)) {
    password = c;
    break;
  }
}
if (!password) throw new Error("demo password not found");

const browser = await chromium.launch();
const admin = await browser.newPage();
await admin.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await admin.fill("#login-email", "dev@example.com");
await admin.fill("#login-password", password);
await admin.click('button[type="submit"]');
await admin.waitForURL(/\/$/, { timeout: 30000 });

await admin.goto(`${BASE}/admin/users`, { waitUntil: "networkidle" });
await admin.getByRole("button", { name: /ساخت کاربر/ }).click();
await admin.waitForTimeout(400);
await admin.fill("#new-user-name", "کاربر آزمایشی ۱۶۴");
await admin.fill("#new-user-email", email);
await admin.locator("#new-user-email").press("Enter");
await admin.waitForTimeout(2000);
const tempPassword = (await admin.locator("p.font-mono").first().innerText()).trim();
console.log("temp password length", tempPassword.length);

// خروج مدیر
await admin.evaluate(async () => {
  await fetch("/api/auth/signout", { method: "POST" });
});
await admin.context().clearCookies();

// ورود با رمز موقت → باید به change-password برود
const user = await browser.newPage();
await user.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await user.fill("#login-email", email);
await user.fill("#login-password", tempPassword);
await user.click('button[type="submit"]');
await user.waitForURL(/\/change-password/, { timeout: 30000 });
console.log("first login redirected", user.url());

// تلاش برای باز کردن صفحهٔ دیگر پیش از تغییر رمز
await user.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await user.waitForTimeout(800);
console.log("blocked other page", user.url().includes("/change-password"));

// تغییر رمز
await user.fill("#current-password", tempPassword);
await user.fill("#new-password", newPassword);
await user.fill("#confirm-password", newPassword);
await user.click('button[type="submit"]');
await user.waitForTimeout(2500);
console.log("after change url", user.url());
console.log("alerts", await user.locator("[role=alert]").allInnerTexts());
console.log("body tail", (await user.locator("body").innerText()).slice(-400));
await user.waitForURL(/\/login/, { timeout: 30000 });
console.log("password changed, back to login", user.url());

// ورود با رمز جدید
await user.fill("#login-email", email);
await user.fill("#login-password", newPassword);
await user.click('button[type="submit"]');
await user.waitForURL(/\/$/, { timeout: 30000 });
console.log("login with new password", user.url());

// پنل مدیر: برچسب رمز موقت باید رفته باشد
await admin.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await admin.fill("#login-email", "dev@example.com");
await admin.fill("#login-password", password);
await admin.click('button[type="submit"]');
await admin.waitForURL(/\/$/, { timeout: 30000 });
await admin.goto(`${BASE}/admin/users`, { waitUntil: "networkidle" });
const rowText = await admin.locator("tr", { hasText: email }).first().innerText();
console.log("admin row after change", rowText.replace(/\s+/g, " ").slice(0, 200));

await browser.close();
await prisma.user.delete({ where: { email } });
await prisma.$disconnect();
console.log("done");
