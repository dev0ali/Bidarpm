import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const base = 'https://bidar-project-ja7q.zai-ai.site';
await page.goto(`${base}/login`, { waitUntil: 'networkidle', timeout: 60000 });
await page.fill('#email', 'dev@example.com');
await page.fill('#password', process.env.QA_DEV_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(4000);
const id='cmx7fpjqy0003oxlsuoxrgnpf';
for (const tab of ['documents','roadmap']) {
  await page.goto(`${base}/projects/${id}?tab=${tab}`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2000);
  const text = await page.textContent('body');
  console.log(tab, {
    docs: text.includes('اسناد پروژه'),
    upload: text.includes('بارگذاری سند'),
    categories: text.includes('مستندات فنی') && text.includes('مستندات محصول'),
    timeline: text.includes('خط زمانی یکپارچه پروژه'),
    milestone: text.includes('نقطه عطف'),
  });
}
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}/tasks`, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(1500);
const dims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
console.log('mobile', dims, dims.sw <= dims.cw + 2 ? 'OK' : 'OVERFLOW');
await browser.close();
