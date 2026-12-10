// Screenshot the architecture diagrams (RTL Persian, Vazirmatn) into PNGs.
import { chromium } from "playwright";
import fs from "node:fs";

const DIR = "/home/z/my-project/scripts/source-report/diagrams";
const OUT = "/home/z/my-project/scripts/report-assets/arch";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ deviceScaleFactor: 2 });
const jobs = [
  ["d1-layers.html", "d1-layers.png"],
  ["d2-tree.html", "d2-tree.png"],
  ["d3-lifecycle.html", "d3-lifecycle.png"],
  ["d4-er.html", "d4-er.png"],
];

for (const [html, png] of jobs) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1200 } });
  await page.goto(`file://${DIR}/${html}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400); // fonts settle
  const el = await page.$("#poster");
  if (!el) throw new Error(`#poster missing in ${html}`);
  await el.screenshot({ path: `${OUT}/${png}` });
  const box = await el.boundingBox();
  console.log(`${png}: ${Math.round(box.width)}x${Math.round(box.height)} css px`);
  await page.close();
}
await browser.close();
console.log("done");
