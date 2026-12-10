import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const base = 'https://bidar-project-ja7q.zai-ai.site';
await page.goto(`${base}/login`, { waitUntil: 'networkidle', timeout: 60000 });
await page.fill('#email', 'reza@bidar.local');
await page.fill('#password', process.env.QA_DEMO_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(4000);
console.log('url', page.url());
const text = await page.textContent('body');
for (const n of ['پروژه‌های نیازمند توجه','پروژه‌های من','فعالیت‌های اخیر','مرکز اقدام من','نسخهٔ ۱.۶.۶']) {
  console.log(n, text.includes(n));
}
console.log('user', text.includes('رضا نوری'), text.includes('توسعه‌دهنده'));
await page.goto(`${base}/tasks`, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(2000);
const t2 = await page.textContent('body');
for (const n of ['همه وظایف','بک‌لاگ','انجام نشده','انجام شده','در حال بررسی']) console.log('tasks', n, t2.includes(n));
await page.screenshot({ path: '/tmp/live-dashboard.png', fullPage: false });
await browser.close();
