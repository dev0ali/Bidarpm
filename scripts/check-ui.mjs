import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:3100/login', { waitUntil: 'networkidle' });
await page.fill('#email', 'client@example.com');
await page.fill('#password', process.env.QA_CLIENT_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(3000);
console.log('URL:', page.url());
const text = await page.textContent('body');
for (const needle of ['پروژه‌های نیازمند توجه','پروژه‌های من','فعالیت‌های اخیر','مرکز اقدام من','وظایف من','برنامه ۷ روز آینده']) {
  console.log(needle, text.includes(needle));
}
console.log('VERSION:', (text.match(/نسخهٔ\s+[۰-۹.]+/)||[])[0]);
await page.screenshot({ path: '/tmp/dashboard-check.png', fullPage: true });
await browser.close();
