// Local v1.6.6 smoke test against a test copy of the database.
// Verifies: login page, version label, /register redirect, /reset-status, security headers,
// mustChangePassword proxy guard, real login (probe + documented demo admin), new v1.6.6 pages.
import { chromium } from "playwright";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
let pass = 0;
let fail = 0;
function check(name, ok, detail = "") {
  if (ok) {
    pass++;
    console.log(`PASS ${name}${detail ? " — " + detail : ""}`);
  } else {
    fail++;
    console.log(`FAIL ${name}${detail ? " — " + detail : ""}`);
  }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();

// 1) login page + version label
const resp = await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
check("login page 200", resp.status() === 200);
const body = (await page.textContent("body")) || "";
check("version ۱.۶.۶ visible", body.includes("۱.۶.۶"), "footer/brand");
check("no example.com support hint", !body.includes("example.com"));

// 2) register removed → redirect to /login
const reg = await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
check("register redirects", reg.url().includes("/login"));

// 3) reset-status (PR tracking page)
const rs = await page.goto(`${BASE}/reset-status`, { waitUntil: "domcontentloaded" });
check("reset-status 200", rs.status() === 200);

// 4) security headers
const api = await page.request.get(`${BASE}/login`);
const h = api.headers();
check("CSP header", String(h["content-security-policy"] || "").includes("default-src 'self'"));
check("HSTS header", String(h["strict-transport-security"] || "").includes("max-age=31536000"));
check("nosniff", h["x-content-type-options"] === "nosniff");
check("frame-ancestors self", String(h["content-security-policy"] || "").includes("frame-ancestors"));

// 5) unauthenticated /dashboard → redirect to /login
const dash = await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
check("dashboard requires auth", dash.url().includes("/login"));

// 6) probe login → mustChangePassword forces /change-password
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", "v166-probe@bidar.local");
await page.fill("#password", "Probe-Temp-166x!");
await page.click('button[type="submit"]');
await page.waitForURL(/change-password|dashboard|login/, { timeout: 20000 });
await page.waitForTimeout(1200);
const url1 = page.url();
check("mustChangePassword guard → /change-password", url1.includes("/change-password"), url1);

// other routes blocked while temp password active
const blocked = await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
check("dashboard blocked until password change", blocked.url().includes("/change-password"), blocked.url());

// 7) change password → then forced re-login
await page.goto(url1, { waitUntil: "networkidle" });
const pwInputs = page.locator('input[type="password"]');
const n = await pwInputs.count();
if (n >= 3) {
  await pwInputs.nth(0).fill("Probe-Temp-166x!");
  await pwInputs.nth(1).fill("Probe-New-166x-strong!");
  await pwInputs.nth(2).fill("Probe-New-166x-strong!");
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2500);
  check("change-password submitted", true);
} else {
  check("change-password form fields", false, `found ${n} password inputs`);
}

// 8) login as documented demo admin (dev@example.com) on fresh context
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page2 = await ctx2.newPage();
await page2.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page2.fill("#email", "dev@example.com");
await page2.fill("#password", process.env.QA_DEV_PASSWORD ?? "");
await page2.click('button[type="submit"]');
await page2.waitForTimeout(3500);
const url2 = page2.url();
check("demo admin login works", !url2.includes("/login"), url2);

// 9) v1.6.6 dashboard shows the demo project
const dbody = (await page2.textContent("body")) || "";
check("dashboard renders", dbody.length > 500, `len=${dbody.length}`);
check("demo project visible", dbody.includes("فروشگاه آنلاین"));

// 10) new v1.6.6 routes respond 200 for logged-in user
for (const path of ["/inbox", "/reports", "/tasks", "/settings", "/projects", "/notifications"]) {
  const r = await page2.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  check(`${path} 200`, r.status() === 200, r.url());
}

// 11) admin panel reachable for SITE_ADMIN
const adm = await page2.goto(`${BASE}/admin/users`, { waitUntil: "domcontentloaded" });
check("admin users page 200", adm.status() === 200, adm.url());
const abody = (await page2.textContent("body")) || "";
check("admin panel shows user list", abody.includes("dev@example.com"));

// 12) project detail page (redesigned) renders
await page2.goto(`${BASE}/projects`, { waitUntil: "domcontentloaded" });
const pbody = (await page2.textContent("body")) || "";
check("projects list shows phase labels", pbody.includes("توسعه") || pbody.includes("مرحله"));

await browser.close();
console.log(`\n==== RESULT: ${pass} passed, ${fail} failed ====`);
process.exit(fail > 0 ? 1 : 0);
