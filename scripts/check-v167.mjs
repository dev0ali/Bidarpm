import { chromium } from 'playwright';
const browser = await chromium.launch();
const base = 'http://127.0.0.1:3100';
let pass=0, fail=0;
const check=(n,ok,d='')=>{ (ok?pass++:fail++); console.log(`${ok?'PASS':'FAIL'} ${n}${d?' — '+d:''}`); };

// ── ندا: مجری تیم طراحی در فروشگاه ──
const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const p1 = await ctx1.newPage();
await p1.goto(`${base}/login`, { waitUntil: 'networkidle' });
await p1.fill('#email', 'neda@bidar.local');
await p1.fill('#password', process.env.QA_DEMO_PASSWORD ?? "");
await p1.click('button[type="submit"]');
await p1.waitForTimeout(2500);
check('neda login', !p1.url().includes('/login'), p1.url());
const dash1 = await p1.textContent('body');
check('upcoming renamed', dash1.includes('وظایف پیش‌رو'), '');
check('project card shows team', dash1.includes('طراحی محصول') || dash1.includes('مدیریت همهٔ تیم‌ها') || dash1.includes('بدون تیم'), '');
// فروشگاه tasks — فقط تیم طراحی
await p1.goto(`${base}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=tasks`, { waitUntil: 'networkidle' });
await p1.waitForTimeout(1500);
const t1 = await p1.textContent('body');
check('design team task visible', t1.includes('طراحی صفحهٔ پرداخت') || t1.includes('نمایش خطای درگاه'), '');
check('dev task hidden', !t1.includes('بهینه‌سازی کوئری فهرست کالا'), '');
check('team tag on board', t1.includes('طراحی محصول'), '');
await p1.screenshot({ path: '/tmp/v167-neda-board.png', fullPage: true });
await ctx1.close();

// ── مهدی: مدیر پروژه فروشگاه ──
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const p2 = await ctx2.newPage();
await p2.goto(`${base}/login`, { waitUntil: 'networkidle' });
await p2.fill('#email', 'dev@example.com');
await p2.fill('#password', process.env.QA_DEV_PASSWORD ?? "");
await p2.click('button[type="submit"]');
await p2.waitForTimeout(2500);
await p2.goto(`${base}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=tasks`, { waitUntil: 'networkidle' });
await p2.waitForTimeout(1500);
const t2 = await p2.textContent('body');
check('pm sees dev tasks', t2.includes('بهینه‌سازی کوئری فهرست کالا'), '');
check('pm sees design tasks', t2.includes('طراحی صفحهٔ پرداخت'), '');
// تنظیمات: تیم‌ها و دسترسی بین‌تیمی
await p2.goto(`${base}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=settings`, { waitUntil: 'networkidle' });
await p2.waitForTimeout(1500);
const s2 = await p2.textContent('body');
check('teams manager', s2.includes('تیم‌های پروژه') && s2.includes('طراحی محصول'), '');
check('cross team grants', s2.includes('دسترسی بین تیم‌ها') && s2.includes('لغو مجوز'), '');
check('invite email removed', !s2.includes('دعوت همکار به نمای نظارت'), '');
await p2.screenshot({ path: '/tmp/v167-settings.png', fullPage: true });
// اعضا: ستون تیم
await p2.goto(`${base}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=members`, { waitUntil: 'networkidle' });
await p2.waitForTimeout(1200);
const m2 = await p2.textContent('body');
check('members team column', m2.includes('تیم در پروژه'), '');
// افراد و تیم‌ها + عملکرد فرد
await p2.goto(`${base}/people`, { waitUntil: 'networkidle' });
await p2.waitForTimeout(1200);
const pe2 = await p2.textContent('body');
check('people page', pe2.includes('مشاهدهٔ پروژه‌ها و تیم‌ها'), '');
const perfBtn = p2.locator('button', { hasText: 'عملکرد فرد' }).nth(2);
if (await perfBtn.count()) {
  await perfBtn.click();
  await p2.waitForTimeout(600);
  await p2.locator('button', { hasText: 'نمایش گزارش' }).click();
  await p2.waitForTimeout(1500);
  const perf = await p2.textContent('body');
  check('performance dialog', perf.includes('عملکرد فرد') && (perf.includes('تمام‌شده') || perf.includes('دسترسی')), '');
  await p2.screenshot({ path: '/tmp/v167-performance.png' });
}
await ctx2.close();

console.log(`\n==== v1.6.7 suite: ${pass} passed, ${fail} failed ====`);
await browser.close();
process.exit(fail > 0 ? 1 : 0);
