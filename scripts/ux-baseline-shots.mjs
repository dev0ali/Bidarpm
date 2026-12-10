/**
 * BDR-169-3 §14: اسکرین‌شات «بعد» برای بسته‌های ۲۲، ۲۳، ۳۴ و ۳۷ در عرض ۱۳۶۶ و ۳۶۰.
 * اجرا: node scripts/ux-baseline-shots.mjs (سرور ۳۱۰۰ روشن باشد)
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.SHOTS_BASE_URL || "http://127.0.0.1:3100";
const OUT = "docs/ux-baseline-1.6.9/after";
fs.mkdirSync(OUT, { recursive: true });

const ADMIN = { email: "dev@example.com", password: "Bidar!Test1699" };
const CLIENT = { email: "ali@bidar.local", password: "A11yClient!1699" };

const VIEWS = [
  { name: "22-admin-overview", url: "/admin", who: "admin" },
  { name: "23-notifications", url: "/notifications", who: "admin" },
  { name: "34-board-statuses", url: null, who: "admin" }, // اولین پروژه، تب کارها
  { name: "37-client-home", url: "/client", who: "client" },
];

async function login(page, who) {
  const creds = who === "admin" ? ADMIN : CLIENT;
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", creds.email);
  await page.fill("#password", creds.password);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
}

const browser = await chromium.launch();
for (const width of [1366, 360]) {
  const adminCtx = await browser.newContext({ viewport: { width, height: 900 } });
  const adminPage = await adminCtx.newPage();
  await login(adminPage, "admin");

  let boardUrl = null;
  for (const v of VIEWS) {
    let url = v.url;
    if (!url) {
      if (!boardUrl) {
        await adminPage.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
        const links = await adminPage.locator("a[href^='/projects/']").all();
        for (const l of links) {
          const href = await l.getAttribute("href");
          if (href && /^\/projects\/[^/]+$/.test(href) && !href.endsWith("/new")) {
            boardUrl = `${href}?tab=tasks`;
            break;
          }
        }
      }
      url = boardUrl;
    }
    if (!url) continue;
    await adminPage.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
    await adminPage.screenshot({
      path: path.join(OUT, `${v.name}-${width}.png`),
      fullPage: false,
    });
    console.log(`saved ${v.name}-${width}.png`);
  }
  await adminCtx.close();

  const clientCtx = await browser.newContext({ viewport: { width, height: 900 } });
  const clientPage = await clientCtx.newPage();
  try {
    await login(clientPage, "client");
    await clientPage.goto(`${BASE}/client`, { waitUntil: "networkidle" });
    await clientPage.screenshot({
      path: path.join(OUT, `37-client-home-${width}.png`),
      fullPage: false,
    });
    console.log(`saved 37-client-home-${width}.png`);
  } catch {
    console.log("skip client (login failed)");
  }
  await clientCtx.close();
}
await browser.close();
console.log("done ->", OUT);
