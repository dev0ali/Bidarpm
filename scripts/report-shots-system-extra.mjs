// Extra interaction screenshots for the full-system report
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "http://127.0.0.1:3100";
const OUT = "/home/z/my-project/scripts/report-assets/system";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", "dev@example.com");
await page.fill("#password", process.env.QA_DEV_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(3000);

async function shot(name, fullPage = false) {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log("shot", name);
}

await page.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /فهرست/ }).first().click();
await shot("22-tasks-list");
await page.getByRole("button", { name: /بک‌لاگ/ }).first().click();
await shot("23-tasks-backlog");
await page.getByRole("button", { name: /برد کانبان/ }).first().click();
await page.waitForTimeout(800);
// task detail dialog
try {
  await page.locator("button.line-clamp-2").first().click();
  await page.waitForTimeout(2000);
  await shot("21-task-dialog");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
} catch (e) {
  console.log("task dialog skipped", e.message);
}
// create task dialog
try {
  await page.getByRole("button", { name: /ثبت وظیفه/ }).first().click();
  await page.waitForTimeout(1800);
  await shot("47-task-create-dialog");
  await page.keyboard.press("Escape");
} catch (e) {
  console.log("create task skipped", e.message);
}
// requests new form
await page.goto(`${BASE}/requests`, { waitUntil: "networkidle" });
try {
  const btn = page.getByRole("button", { name: /درخواست جدید|ثبت درخواست/ }).first();
  if (await btn.count()) {
    await btn.click();
    await page.waitForTimeout(1500);
    await shot("48-request-new");
    await page.keyboard.press("Escape");
  }
} catch (e) {
  console.log("request form skipped", e.message);
}
// admin create user dialog
await page.goto(`${BASE}/admin/users`, { waitUntil: "networkidle" });
try {
  const btn = page.getByRole("button", { name: /کاربر جدید|ایجاد کاربر/ }).first();
  if (await btn.count()) {
    await btn.click();
    await page.waitForTimeout(1500);
    await shot("49-admin-user-create");
    await page.keyboard.press("Escape");
  }
} catch (e) {
  console.log("admin create skipped", e.message);
}
// project settings: teams section (scroll)
await page.goto(`${BASE}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=settings`, { waitUntil: "networkidle" });
try {
  await page.getByText(/تیم‌های پروژه|دسترسی بین تیم‌ها/).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await shot("50-project-teams-settings");
} catch (e) {
  console.log("teams settings skipped", e.message);
}
// roadmap / milestones already captured; documents editor view
await page.goto(`${BASE}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=documents`, { waitUntil: "networkidle" });
try {
  const open = page.getByRole("button", { name: /مشاهده|ویرایش|باز کردن/ }).first();
  if (await open.count()) {
    await open.click();
    await page.waitForTimeout(1800);
    await shot("51-document-editor");
    await page.keyboard.press("Escape");
  }
} catch (e) {
  console.log("doc editor skipped", e.message);
}
// conversation detail
await page.goto(`${BASE}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=conversations`, { waitUntil: "networkidle" });
try {
  const row = page.getByRole("button", { name: /مشاهده|باز کردن/ }).first();
  if (await row.count()) {
    await row.click();
    await page.waitForTimeout(1500);
    await shot("52-conversation-detail");
    await page.keyboard.press("Escape");
  }
} catch (e) {
  console.log("conversation skipped", e.message);
}

await browser.close();
console.log("EXTRA DONE");
