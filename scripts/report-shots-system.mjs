// Screenshot set for the full-system report (v1.6.7)
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "http://127.0.0.1:3100";
const OUT = "/home/z/my-project/scripts/report-assets/system";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();

async function shot(page, name, opts = {}) {
  await page.waitForTimeout(1200);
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

// ---------- Auth pages (logged out) ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await shot(page, "01-login");
  await page.goto(`${BASE}/register`, { waitUntil: "networkidle" });
  await shot(page, "02-register");
  await page.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
  await shot(page, "03-forgot-password");
  await ctx.close();
}

// ---------- Developer / PM / site admin ----------
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await login(ctx, "dev@example.com", process.env.QA_DEV_PASSWORD ?? "");

await shot(page, "04-dashboard", { fullPage: true });
await page.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
await shot(page, "05-projects");
await page.goto(`${BASE}/projects?health=ATTENTION`, { waitUntil: "networkidle" });
await shot(page, "06-projects-attention");
await page.goto(`${BASE}/projects/new`, { waitUntil: "networkidle" });
await shot(page, "07-project-new");

const PID = "cmx7fpjqy0003oxlsuoxrgnpf"; // BDR-1001
const tabs = [
  ["overview", "08-project-overview"],
  ["tasks", "09-project-tasks"],
  ["roadmap", "10-project-roadmap"],
  ["conversations", "11-project-conversations"],
  ["documents", "12-project-documents"],
  ["logs", "13-project-logs"],
  ["calendar", "14-project-calendar"],
  ["members", "15-project-members"],
  ["files", "16-project-files"],
  ["ideas", "17-project-ideas"],
  ["github", "18-project-github"],
  ["settings", "19-project-settings"],
];
for (const [tab, name] of tabs) {
  await page.goto(`${BASE}/projects/${PID}?tab=${tab}`, { waitUntil: "networkidle" });
  await shot(page, name, { fullPage: tab === "overview" || tab === "settings" });
}

await page.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
await shot(page, "20-tasks-board");
// task detail dialog
try {
  const card = page.locator('[data-task-card], button[data-task-id], [role="button"][data-task-id]').first();
  if (await card.count()) {
    await card.click();
    await page.waitForTimeout(1800);
    await shot(page, "21-task-dialog");
    await page.keyboard.press("Escape");
  } else {
    const btn = page.getByRole("button", { name: /جزئیات/ }).first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(1800);
      await shot(page, "21-task-dialog");
      await page.keyboard.press("Escape");
    }
  }
} catch (e) {
  console.log("task dialog skipped", e.message);
}
await page.goto(`${BASE}/tasks?view=LIST`, { waitUntil: "networkidle" });
await shot(page, "22-tasks-list");
await page.goto(`${BASE}/tasks?view=BACKLOG`, { waitUntil: "networkidle" });
await shot(page, "23-tasks-backlog");

await page.goto(`${BASE}/requests`, { waitUntil: "networkidle" });
await shot(page, "24-requests");
await page.goto(`${BASE}/inbox`, { waitUntil: "networkidle" });
await shot(page, "25-inbox");
await page.goto(`${BASE}/calendar`, { waitUntil: "networkidle" });
await shot(page, "26-calendar");
await page.goto(`${BASE}/reports`, { waitUntil: "networkidle" });
await shot(page, "27-reports", { fullPage: true });
await page.goto(`${BASE}/messages`, { waitUntil: "networkidle" });
await shot(page, "28-messages");
await page.goto(`${BASE}/notifications`, { waitUntil: "networkidle" });
await shot(page, "29-notifications");
await page.goto(`${BASE}/people`, { waitUntil: "networkidle" });
await shot(page, "30-people");
// performance dialog
try {
  const perf = page.getByRole("button", { name: /عملکرد فرد/ }).first();
  if (await perf.count()) {
    await perf.click();
    await page.waitForTimeout(1800);
    await shot(page, "31-person-performance");
    await page.keyboard.press("Escape");
  }
} catch (e) {
  console.log("perf dialog skipped", e.message);
}
await page.goto(`${BASE}/profile`, { waitUntil: "networkidle" });
await shot(page, "32-profile");
await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await shot(page, "33-settings", { fullPage: true });

const adminPages = [
  ["", "34-admin-overview"],
  ["users", "35-admin-users"],
  ["teams", "36-admin-teams"],
  ["projects", "37-admin-projects"],
  ["invitations", "38-admin-invitations"],
  ["password-resets", "39-admin-password-resets"],
  ["audit", "40-admin-audit"],
  ["settings", "41-admin-settings"],
];
for (const [path, name] of adminPages) {
  await page.goto(`${BASE}/admin${path ? `/${path}` : ""}`, { waitUntil: "networkidle" });
  await shot(page, name);
}
await ctx.close();

// ---------- Client portal ----------
{
  const cctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const cpage = await login(cctx, "client@example.com", process.env.QA_CLIENT_PASSWORD ?? "");
  await cpage.goto(`${BASE}/client`, { waitUntil: "networkidle" });
  await shot(cpage, "42-client-home");
  await cpage.goto(`${BASE}/client/projects/${PID}`, { waitUntil: "networkidle" });
  await shot(cpage, "43-client-project");
  await cctx.close();
}

// ---------- Mobile ----------
{
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const mpage = await login(mctx, "dev@example.com", process.env.QA_DEV_PASSWORD ?? "");
  await mpage.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
  await shot(mpage, "44-mobile-dashboard");
  await mpage.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
  await shot(mpage, "45-mobile-tasks");
  await mpage.goto(`${BASE}/projects/${PID}?tab=overview`, { waitUntil: "networkidle" });
  await shot(mpage, "46-mobile-project");
  await mctx.close();
}

await browser.close();
console.log("ALL DONE");
