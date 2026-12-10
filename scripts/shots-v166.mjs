// Visual check screenshots of the v1.6.6 redesign.
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3100";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.screenshot({ path: "/tmp/render/v166-login.png", fullPage: false });

await page.fill("#email", "dev@example.com");
await page.fill("#password", process.env.QA_DEV_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(3500);
await page.screenshot({ path: "/tmp/render/v166-dashboard.png", fullPage: false });

await page.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
await page.screenshot({ path: "/tmp/render/v166-projects.png", fullPage: false });

await page.goto(`${BASE}/inbox`, { waitUntil: "networkidle" });
await page.screenshot({ path: "/tmp/render/v166-inbox.png", fullPage: false });

await page.goto(`${BASE}/reports`, { waitUntil: "networkidle" });
await page.screenshot({ path: "/tmp/render/v166-reports.png", fullPage: false });

const pid = page.context().pages();
await page.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
await page.screenshot({ path: "/tmp/render/v166-tasks.png", fullPage: false });

await browser.close();
console.log("screenshots done");
