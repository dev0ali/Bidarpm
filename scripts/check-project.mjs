import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:3100/login', { waitUntil: 'networkidle' });
await page.fill('#email', 'dev@example.com');
await page.fill('#password', process.env.QA_DEV_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(2000);
const id='cmx7fpjqy0003oxlsuoxrgnpf';
for (const tab of ['documents','roadmap','tasks']) {
  await page.goto(`http://127.0.0.1:3100/projects/${id}?tab=${tab}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const text = await page.textContent('body');
  console.log('TAB', tab);
  for (const n of ['اسناد پروژه','بارگذاری سند','نیازمندی‌های محصول (PRD)','مستندات فنی','مستندات محصول','خط زمانی یکپارچه پروژه','نقطه عطف','وظایف']) {
    if (text.includes(n)) console.log('  ok', n);
  }
  await page.screenshot({ path: `/tmp/project-${tab}.png`, fullPage: true });
}
await browser.close();
