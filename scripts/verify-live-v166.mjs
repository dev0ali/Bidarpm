// Online verification of the deployed v1.6.6 site + user database.
import { chromium } from "playwright";

const BASE = "https://bidar-project-ja7q.zai-ai.site";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();

// 1) login page + version + no register button
const resp = await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
check("login 200", resp.status() === 200);
const body = (await page.textContent("body")) || "";
check("version ۱.۶.۶ visible", body.includes("۱.۶.۶"));
check("register button hidden", !body.includes("ثبت\u200cنام"));

// 2) headers
const h = (await page.request.get(`${BASE}/login`)).headers();
check("CSP", String(h["content-security-policy"] || "").includes("default-src 'self'"));
check("HSTS", String(h["strict-transport-security"] || "").includes("max-age=31536000"));
check("nosniff + no x-powered-by", h["x-content-type-options"] === "nosniff" && !h["x-powered-by"]);

// 3) register redirect + reset-status
const reg = await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
check("register redirects to login", reg.url().includes("/login"));
const rs = await page.goto(`${BASE}/reset-status`, { waitUntil: "domcontentloaded" });
check("reset-status 200", rs.status() === 200);

// 4) login with documented demo admin — verifies the deployed DATABASE
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", "dev@example.com");
await page.fill("#password", process.env.QA_DEV_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(4500);
check("demo admin login", !page.url().includes("/login"), page.url());

const dbody = (await page.textContent("body")) || "";
check("dashboard renders", dbody.length > 500, `len=${dbody.length}`);
check("user's database live: demo project", dbody.includes("فروشگاه آنلاین"));
check("v1.6.6 phase badge", dbody.includes("در حال اجرا") || dbody.includes("توسعه"));

// 5) tasks board + new routes
await page.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
const tbody = (await page.textContent("body")) || "";
check("tasks board shows migrated statuses", tbody.includes("شروع\u200cنشده") || tbody.includes("در حال انجام"));
for (const path of ["/inbox", "/reports", "/settings"]) {
  const r = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  check(`${path} 200`, r.status() === 200, r.url());
}

// 6) admin panel reflects the imported database (2 users)
await page.goto(`${BASE}/admin/users`, { waitUntil: "domcontentloaded" });
check("admin users page", page.url().includes("/admin"), page.url());
const abody = (await page.textContent("body")) || "";
check("imported users present (dev@example.com)", abody.includes("dev@example.com"));
check("client@example.com imported", abody.includes("client@example.com"));

// 7) project detail (redesigned single-rail) opens
await page.goto(`${BASE}/projects`, { waitUntil: "networkidle" });
const prLink = page.locator('a[href*="/projects/"]').first();
if (await prLink.count()) {
  const href = await prLink.getAttribute("href");
  await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
  check("project detail opens", page.url().includes("/projects/"), page.url());
  const pbody = (await page.textContent("body")) || "";
  check("project detail content", pbody.includes("فروشگاه") || pbody.includes("پروژه"));
} else {
  check("project link found", false, "no link");
}

await browser.close();
console.log(`\n==== ONLINE RESULT: ${pass} passed, ${fail} failed ====`);
process.exit(fail > 0 ? 1 : 0);
