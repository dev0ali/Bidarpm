import { chromium } from "playwright";
import fs from "node:fs";
const axeSource = fs.readFileSync("node_modules/axe-core/axe.js", "utf8");
const BASE = "http://127.0.0.1:3000";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", "dev@example.com");
await page.fill("#password", "vRKdEv94Uix9");
await page.click("button[type=submit]");
await page.waitForURL((u) => !u.pathname.startsWith("/login"));
await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
await page.addScriptTag({ content: axeSource });
const res = await page.evaluate(async () => await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"] } }));
for (const v of res.violations) {
  console.log("==", v.id, v.impact);
  for (const n of v.nodes) { console.log("  ", n.target.join(" "), "|", (n.failureSummary||"").split("\n").slice(0,3).join(" / ")); console.log("    HTML:", (n.html||"").slice(0,200)); }
}
await browser.close();
