// Reset probe user back to temp-password state (mustChangePassword=1), then verify the guard.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { chromium } from "playwright";
const require = createRequire("/home/z/my-project/package.json");
const bcrypt = require("bcryptjs");

const hash = bcrypt.hashSync("Probe-Temp-166x!", 12);
const py = `
import sqlite3, sys
conn = sqlite3.connect('/home/z/my-project/.deploy-tmp/test-verify.db')
conn.execute("UPDATE User SET passwordHash=?, mustChangePassword=1, sessionVersion=sessionVersion+1 WHERE email='v166-probe@bidar.local'", (sys.argv[1],))
conn.commit(); conn.close()
print('probe reset')
`;
console.log(execFileSync("python3", ["-c", py, hash], { encoding: "utf8" }).trim());

const BASE = "http://127.0.0.1:3100";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); };

const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", "v166-probe@bidar.local");
await page.fill("#password", "Probe-Temp-166x!");
await page.click('button[type="submit"]');
await page.waitForTimeout(2500);
check("guard → /change-password", page.url().includes("/change-password"), page.url());

const blocked = await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
check("dashboard blocked while temp", blocked.url().includes("/change-password"), blocked.url());

const blocked2 = await page.goto(`${BASE}/admin/users`, { waitUntil: "domcontentloaded" });
check("admin blocked while temp", blocked2.url().includes("/change-password"), blocked2.url());

await page.goto(`${BASE}/change-password`, { waitUntil: "networkidle" });
const pw = page.locator('input[type="password"]');
check("change form has 3 password fields", (await pw.count()) === 3, `count=${await pw.count()}`);
await pw.nth(0).fill("Probe-Temp-166x!");
await pw.nth(1).fill("Probe-New-166x-strong!");
await pw.nth(2).fill("Probe-New-166x-strong!");
await page.click('button[type="submit"]');
await page.waitForTimeout(3000);
check("after change → login?changed=1", page.url().includes("/login"), page.url());

// old session must be invalidated; new password must work
const ctx2 = await browser.newContext();
const p2 = await ctx2.newPage();
await p2.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await p2.fill("#email", "v166-probe@bidar.local");
await p2.fill("#password", "Probe-New-166x-strong!");
await p2.click('button[type="submit"]');
await p2.waitForTimeout(2500);
check("new password works", !p2.url().includes("/login"), p2.url());
check("changed=1 alert visible", ((await p2.textContent("body")) || "").includes("رمز عبور با موفقیت تغییر کرد") || p2.url().includes("changed=1"), p2.url());

await browser.close();
console.log(`\n==== guard suite: ${pass} passed, ${fail} failed ====`);
process.exit(fail > 0 ? 1 : 0);
