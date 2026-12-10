// استخراج همهٔ عناوین بخش‌های داشبورد با موقعیت عمودی
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3100";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", "dev@example.com");
await page.fill("#password", process.env.QA_DEV_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(3500);
await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);

const out = await page.evaluate(() => {
  const res = [];
  const sel = "h1,h2,h3,[id$=-title],[class*=CardTitle]";
  for (const el of document.querySelectorAll(sel)) {
    const t = (el.textContent || "").trim();
    if (!t || t.length > 45) continue;
    const r = el.getBoundingClientRect();
    res.push({ t, top: Math.round(r.top + window.scrollY) });
  }
  // همچنین کارت‌های شاخص KPI
  const kpi = [];
  for (const el of document.querySelectorAll("a[href^='/projects/'] .text-2xl, [class*=grid] .font-bold")) {
    const t = (el.textContent || "").trim();
    if (/^\d+$/.test(t)) {
      const r = el.getBoundingClientRect();
      kpi.push(Math.round(r.top + window.scrollY));
    }
  }
  return { heads: res, kpiNums: kpi.slice(0, 3), pageH: document.body.scrollHeight };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
