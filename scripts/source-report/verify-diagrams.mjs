// Verify diagram PNGs: size, non-white ratio, and DOM overflow check.
import { chromium } from "playwright";
import fs from "fs";
import { execSync } from "node:child_process";

const DIR = "/home/z/my-project/scripts/source-report/diagrams";
const OUT = "/home/z/my-project/scripts/report-assets/arch";

// 1) pixel stats via python (PIL might not exist; use file + a tiny pure-js png check via ImageMagick if available)
for (const f of ["d1-layers.png", "d2-tree.png", "d3-lifecycle.png", "d4-er.png"]) {
  const p = `${OUT}/${f}`;
  const st = fs.statSync(p);
  const info = execSync(`python3 -c "
from PIL import Image
import sys
im = Image.open('${p}').convert('L')
w,h = im.size
px = im.tobytes()
nonwhite = sum(1 for v in px if v < 245)
print(f'{w}x{h} nonwhite={nonwhite*100//len(px)}%')
"`).toString().trim();
  console.log(`${f}: ${(st.size/1024/1024).toFixed(2)}MB ${info}`);
}

// 2) overflow + font check in browser
const browser = await chromium.launch();
for (const [html, png] of [
  ["d1-layers.html", "d1-layers.png"],
  ["d2-tree.html", "d2-tree.png"],
  ["d3-lifecycle.html", "d3-lifecycle.png"],
  ["d4-er.html", "d4-er.png"],
]) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1200 } });
  await page.goto(`file://${DIR}/${html}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  const report = await page.evaluate(() => {
    const poster = document.getElementById("poster");
    const pr = poster.getBoundingClientRect();
    const issues = [];
    // elements overflowing poster bounds
    document.querySelectorAll("#poster *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > pr.right + 2 || r.left < pr.left - 2 || r.bottom > pr.bottom + 2) {
        issues.push(`overflow: ${el.className || el.tagName} (${Math.round(r.right - pr.right)}px right)`);
      }
    });
    // font loaded?
    const fontLoaded = document.fonts.check('16px Vazirmatn');
    // tofu detection: measure a Persian string width vs expected
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = '16px Vazirmatn';
    const wFa = ctx.measureText('سلام دنیا').width;
    ctx.font = '16px serif';
    const wSer = ctx.measureText('سلام دنیا').width;
    return { poster: `${Math.round(pr.width)}x${Math.round(pr.height)}`, fontLoaded, wFa: Math.round(wFa), issues: issues.slice(0, 6) };
  });
  console.log(`${html}:`, JSON.stringify(report));
  await page.close();
}
await browser.close();
