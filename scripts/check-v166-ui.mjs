import { chromium } from 'playwright';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const base = 'http://127.0.0.1:3100';
const log = (...a) => console.log(...a);

await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
await page.fill('#email', 'client@example.com');
await page.fill('#password', process.env.QA_CLIENT_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(2500);
log('login url', page.url());

await page.goto(`${base}/tasks`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const tasksText = await page.textContent('body');
for (const n of ['همه وظایف','بک‌لاگ','انجام نشده','در حال انجام','در حال بررسی','انجام شده','وظایف من','فیلتر وضعیت','مسئول انجام']) {
  log('tasks', n, tasksText.includes(n));
}
log('board columns', await page.locator('text=انجام نشده').count(), await page.locator('text=در حال انجام').count(), await page.locator('text=در حال بررسی').count(), await page.locator('text=انجام شده').count());
await page.screenshot({ path: '/tmp/tasks-board.png', fullPage: true });

// open first task title (button inside board card)
const titleButton = page.locator('button.w-full.text-right').first();
log('title buttons', await page.locator('button.w-full.text-right').count());
if (await titleButton.count()) {
  await titleButton.click();
  await page.waitForTimeout(2500);
  const dlg = await page.textContent('body');
  log('dialog history', dlg.includes('تاریخچه تغییرات'));
  log('dialog review', dlg.includes('بازبینی و تأیید ناظر'));
  log('dialog desc', dlg.includes('توضیحات'));
  await page.screenshot({ path: '/tmp/task-dialog.png', fullPage: false });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
}

await page.goto(`${base}/projects?health=ATTENTION`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const projText = await page.textContent('body');
log('attention filter', projText.includes('نیازمند توجه'), projText.includes('پروژه نمایش داده می‌شود'));
await page.screenshot({ path: '/tmp/projects-attention.png', fullPage: true });

await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.screenshot({ path: '/tmp/dashboard-v166.png', fullPage: true });

await browser.close();
