import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
await page.goto('http://127.0.0.1:3100/login', { waitUntil: 'networkidle' });
await page.fill('#email', 'client@example.com');
await page.fill('#password', process.env.QA_CLIENT_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(2500);
for (const path of ['/dashboard','/tasks','/projects']) {
  await page.goto(`http://127.0.0.1:3100${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const dims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  console.log(path, dims, dims.sw <= dims.cw + 2 ? 'OK' : 'OVERFLOW');
  await page.screenshot({ path: `/tmp/mobile-${path.replace('/','')}.png`, fullPage: true });
}
await browser.close();
