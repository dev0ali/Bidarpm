// دو اسکرین‌شات تکمیلی: فهرست وظایف و اعلان‌ها (هر دو در ۱.۶.۸ تغییر کرده‌اند)
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3100";
const OUT = "/home/z/my-project/scripts/report-assets/system-v168";

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", "dev@example.com");
await page.fill("#password", process.env.QA_DEV_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(3500);

for (const [url, name] of [
  ["/tasks?view=LIST", "18-tasks-list"],
  ["/notifications", "19-notifications"],
]) {
  await page.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot", name);
}
await browser.close();
console.log("DONE");
