/**
 * راستی‌آزمایی v1.6.2 — صفحات عمومی، سیاست عضویت، کانال بازیابی و دسترس‌پذیری.
 * اجرا: node scripts/verify-v162.mjs
 */
import { chromium } from "playwright";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function readEnvPassword() {
  const text = fs.readFileSync(".env.local", "utf8");
  const match = text.match(/^DEMO_SEED_PASSWORD=(.+)$/m);
  return match ? match[1].trim().replace(/^["']|["']$/g, "") : "";
}

function readDemoPassword(email) {
  const files = [
    "download/Beidar-demo-credentials.txt",
    "download/Project-Desk-demo-credentials.txt",
    "download/Bidar-credentials-fa.txt",
  ];
  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(email)) {
        for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
          const m = lines[j].match(/رمز[^:]*:\s*(\S+)/);
          if (m) return m[1];
        }
      }
    }
  }
  return "";
}

const TEST_EMAIL = `v162-${Date.now()}@example.com`;
const TEST_PASSWORD = "Test-162-Pass";
const NEW_PASSWORD = "Test-162-NewPass";

async function noHorizontalOverflow(page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
  );
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // ---------- /login ----------
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  check("login h1", (await page.locator("h1").count()) === 1, await page.locator("h1").innerText());
  check(
    "login forgot link underlined",
    await page.evaluate(() => {
      const a = [...document.querySelectorAll("a")].find((x) =>
        x.textContent?.includes("رمز را فراموش")
      );
      return a ? getComputedStyle(a).textDecorationLine.includes("underline") : false;
    })
  );

  await page.click('button[type="submit"]');
  await page.waitForTimeout(300);
  check("login empty email error", await page.locator("#login-email-error").isVisible());
  check("login empty password error", await page.locator("#login-password-error").isVisible());
  check(
    "login first error focused",
    (await page.evaluate(() => document.activeElement?.id)) === "login-email"
  );
  check(
    "login aria-invalid",
    (await page.locator("#login-email").getAttribute("aria-invalid")) === "true"
  );

  await page.fill("#login-email", "invalid");
  await page.fill("#login-password", "whatever1");
  await page.click('button[type="submit"]');
  await page.waitForTimeout(300);
  check(
    "login invalid email Persian",
    (await page.locator("#login-email-error").innerText()).includes("ایمیل معتبر")
  );

  // ---------- /register ----------
  await page.goto(`${BASE}/register`, { waitUntil: "networkidle" });
  check("register title", (await page.title()).includes("ساخت حساب کاربری"), await page.title());
  check(
    "register no developer wording",
    !(await page.content()).includes("ثبت‌نام توسعه‌دهنده")
  );
  check("register h1", (await page.locator("h1").count()) === 1);
  check(
    "register policy copy",
    (await page.locator("body").innerText()).includes("دسترسی به پروژه‌ها فقط با دعوت")
  );
  check(
    "register name autocomplete",
    (await page.locator("#register-name").getAttribute("autocomplete")) === "name"
  );
  check(
    "register email autocomplete",
    (await page.locator("#register-email").getAttribute("autocomplete")) === "email"
  );

  await page.click('button[type="submit"]');
  await page.waitForTimeout(300);
  check("register name error", await page.locator("#register-name-error").isVisible());
  check("register email error", await page.locator("#register-email-error").isVisible());
  check("register password error", await page.locator("#register-password-error").isVisible());
  check(
    "register first error focused",
    (await page.evaluate(() => document.activeElement?.id)) === "register-name"
  );

  await page.fill("#register-name", "کاربر آزمایشی");
  await page.fill("#register-email", TEST_EMAIL);
  await page.fill("#register-password", "123");
  await page.click('button[type="submit"]');
  await page.waitForTimeout(300);
  check(
    "register short password Persian",
    (await page.locator("#register-password-error").innerText()).includes("۸ کاراکتر")
  );
  check(
    "register password aria-describedby",
    ((await page.locator("#register-password").getAttribute("aria-describedby")) || "").includes(
      "register-password-hint"
    ) &&
      ((await page.locator("#register-password").getAttribute("aria-describedby")) || "").includes(
        "register-password-error"
      )
  );

  // B163-01: قطع ارتباط در ثبت‌نام — خطای فارسی، حفظ فیلدها و پایان انتظار
  await page.fill("#register-password", TEST_PASSWORD);
  await context.setOffline(true);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2000);
  const registerOfflineText = await page.locator("body").innerText();
  check(
    "register offline shows Persian error",
    registerOfflineText.includes("ارتباط با سرور") ||
      registerOfflineText.includes("دوباره تلاش") ||
      registerOfflineText.includes("طولانی")
  );
  check(
    "register offline keeps values",
    (await page.locator("#register-name").inputValue()) === "کاربر آزمایشی" &&
      (await page.locator("#register-email").inputValue()) === TEST_EMAIL &&
      (await page.locator("#register-password").inputValue()) === TEST_PASSWORD
  );
  check(
    "register offline no English error page",
    !registerOfflineText.includes("This page") &&
      !registerOfflineText.includes("Application error") &&
      !registerOfflineText.includes("couldn't load")
  );
  check("register offline button re-enabled", await page.locator('button[type="submit"]').isEnabled());
  await context.setOffline(false);

  // ثبت‌نام موفق پس از بازگشت ارتباط
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/login/, { timeout: 20000 });
  check("register redirects to login", page.url().includes("/login"));
  check("login created alert", (await page.locator("body").innerText()).includes("درخواست ثبت‌نام دریافت شد"));

  // B163-01: قطع ارتباط در ورود — پایان انتظار و پیام فارسی
  await page.fill("#login-email", TEST_EMAIL);
  await page.fill("#login-password", TEST_PASSWORD);
  await context.setOffline(true);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2000);
  const loginOfflineText = await page.locator("body").innerText();
  check(
    "login offline shows Persian error",
    loginOfflineText.includes("ارتباط با سرور") ||
      loginOfflineText.includes("دوباره تلاش") ||
      loginOfflineText.includes("طولانی")
  );
  check(
    "login offline keeps values",
    (await page.locator("#login-email").inputValue()) === TEST_EMAIL &&
      (await page.locator("#login-password").inputValue()) === TEST_PASSWORD
  );
  check("login offline button re-enabled", await page.locator('button[type="submit"]').isEnabled());
  await context.setOffline(false);

  // ورود کاربر تازه و بررسی نبود داده
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/$/, { timeout: 20000 });
  await page.waitForTimeout(1200);
  const homeText = await page.locator("body").innerText();
  check("new user home explains no membership", homeText.includes("حساب شما هنوز به پروژه‌ای دسترسی ندارد"));
  check("new user sees no project names", !homeText.includes("فروشگاه آنلاین"));

  await page.goto(`${BASE}/projects/new`, { waitUntil: "networkidle" });
  const newProjectText = await page.locator("body").innerText();
  check("new project blocked for account without membership", newProjectText.includes("ساخت پروژه برای این حساب فعال نیست"));

  // جست‌وجوی سراسری نباید نام پروژهٔ موجود را نشت دهد
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(500);
  await page.keyboard.type("فروشگاه");
  await page.waitForTimeout(1500);
  const searchText = await page.locator("body").innerText();
  check("global search leaks nothing to account without membership", !searchText.includes("فروشگاه آنلاین"));
  await page.keyboard.press("Escape");

  // عدم نشت داده در صفحات فرا-پروژه و دسترسی مستقیم به پروژهٔ موجود
  for (const path of ["/tasks", "/reports", "/projects"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const text = await page.locator("body").innerText();
    check(`no existing project data on ${path}`, !text.includes("فروشگاه آنلاین"));
  }
  const existingProject = await prisma.project.findFirst({
    where: { status: { not: "ARCHIVED" } },
    select: { id: true },
  });
  if (existingProject) {
    const res = await page.goto(`${BASE}/projects/${existingProject.id}`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(800);
    check(
      "direct project URL is denied for non-member",
      res.status() === 404 || (await page.locator("body").innerText()).includes("پیدا نشد")
    );
  }

  // خروج
  await context.clearCookies();

  // ---------- /forgot-password ----------
  await page.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
  check("forgot h1", (await page.locator("h1").count()) === 1, await page.locator("h1").innerText());
  check("forgot contact section", (await page.locator("body").innerText()).includes("راه تماس سازمانی"));
  check("forgot request form", await page.locator("#reset-email").isVisible());
  check(
    "forgot no example.com address",
    !(await page.locator("body").innerText()).includes("example.com")
  );

  await page.click('button[type="submit"]');
  await page.waitForTimeout(300);
  check("forgot empty email Persian", (await page.locator("#reset-email-error").innerText()).includes("ایمیل"));

  await page.fill("#reset-email", TEST_EMAIL);
  await page.fill("#reset-note", "درخواست آزمایشی نسخهٔ ۱.۶.۳");

  // B163-01: قطع ارتباط در درخواست بازیابی — پیام فارسی و حفظ فیلدها
  await context.setOffline(true);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2000);
  const forgotOfflineText = await page.locator("body").innerText();
  check(
    "forgot offline shows Persian error",
    forgotOfflineText.includes("ارتباط با سرور") ||
      forgotOfflineText.includes("دوباره تلاش") ||
      forgotOfflineText.includes("طولانی")
  );
  check(
    "forgot offline keeps values",
    (await page.locator("#reset-email").inputValue()) === TEST_EMAIL &&
      (await page.locator("#reset-note").inputValue()).includes("۱.۶.۳")
  );
  check("forgot offline button re-enabled", await page.locator('button[type="submit"]').isEnabled());
  await context.setOffline(false);

  await page.click('button[type="submit"]');
  await page.waitForTimeout(1500);
  const forgotText = await page.locator("body").innerText();
  const trackingMatch = forgotText.match(/PR-\d{6}/);
  const trackingCode = trackingMatch ? trackingMatch[0] : "";
  check(
    "forgot success with tracking code",
    forgotText.includes("کد پیگیری") && Boolean(trackingCode),
    trackingCode
  );
  check(
    "forgot success does not reveal account existence",
    !forgotText.includes("حساب یافت نشد") &&
      !forgotText.includes("حساب وجود دارد") &&
      !forgotText.includes("ایمیل ثبت نشده")
  );
  check(
    "forgot success mentions follow-up and response time",
    forgotText.includes("یک روز کاری")
  );

  // تکرار درخواست با همان ایمیل نباید ردیف تازه یا کد تازه بسازد
  await page.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
  await page.fill("#reset-email", TEST_EMAIL);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(1500);
  const repeatText = await page.locator("body").innerText();
  const repeatMatch = repeatText.match(/PR-\d{6}/);
  check(
    "forgot duplicate returns same tracking code",
    Boolean(repeatMatch) && repeatMatch[0] === trackingCode,
    repeatMatch?.[0] ?? ""
  );

  // پاسخ یکسان برای حساب موجود و ناموجود (بدون افشای وجود حساب)
  const nobodyEmail = `v162-nobody-${Date.now()}@example.com`;
  const nobodyContext = await browser.newContext();
  const nobody = await nobodyContext.newPage();
  await nobody.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
  await nobody.fill("#reset-email", nobodyEmail);
  await nobody.click('button[type="submit"]');
  await nobody.waitForTimeout(1500);
  const nobodyText = await nobody.locator("body").innerText();
  const normalize = (text) => text.replace(/PR-\d{6}/g, "PR-XXXXXX").replace(/\s+/g, " ").trim();
  check(
    "forgot response same for existing and unknown account",
    normalize(nobodyText) === normalize(forgotText)
  );
  await nobodyContext.close();

  // ---------- نمای ۳۲۰×۷۲۰: مسیر ثبت/تماس در نمای اول ----------
  const smallContext = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const small = await smallContext.newPage();
  await small.goto(`${BASE}/forgot-password`, { waitUntil: "networkidle" });
  const submitBox = await small
    .locator('#reset-request-form button[type="submit"]')
    .boundingBox();
  check(
    "forgot submit visible in first viewport at 320x720",
    Boolean(submitBox) && submitBox.y + submitBox.height <= 720,
    submitBox ? `${Math.round(submitBox.y + submitBox.height)}px` : "no box"
  );
  check(
    "forgot shortcuts visible at 320",
    (await small.getByRole("link", { name: "ثبت درخواست بازیابی" }).isVisible()) &&
      (await small.getByRole("link", { name: "راه تماس پشتیبانی" }).isVisible())
  );
  check(
    "forgot has only one back link",
    (await small.getByText("بازگشت به صفحهٔ ورود").count()) === 1 &&
      (await small.getByText("بازگشت به ورود", { exact: true }).count()) === 0
  );
  await smallContext.close();

  // ---------- مدیر سامانه (حساب آزمایشی ارتقا می‌یابد) ----------
  await prisma.user.update({
    where: { email: TEST_EMAIL },
    data: { globalRole: "SITE_ADMIN" },
  });
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const admin = await adminContext.newPage();
  await admin.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await admin.fill("#login-email", TEST_EMAIL);
  await admin.fill("#login-password", TEST_PASSWORD);
  await admin.click('button[type="submit"]');
  await admin.waitForURL(/\/$/, { timeout: 20000 });
  await admin.waitForTimeout(800);

  await admin.goto(`${BASE}/admin/password-resets`, { waitUntil: "networkidle" });
  const adminText = await admin.locator("body").innerText();
  check("admin reset page lists request", adminText.includes(TEST_EMAIL));
  check("admin reset page shows tracking code", adminText.includes(trackingCode));
  check("admin reset page pending badge", adminText.includes("در انتظار بررسی"));

  const targetRow = admin.locator("tr", { hasText: TEST_EMAIL }).first();
  const issueButton = targetRow.getByRole("button", { name: /صدور لینک بازیابی/ });
  check("admin issue button visible", await issueButton.isVisible());
  await issueButton.click();
  await admin.waitForTimeout(1200);
  const linkText = await targetRow
    .locator("p[dir='ltr'].break-all")
    .first()
    .innerText()
    .catch(() => "");
  check("admin issued one-time link", linkText.startsWith("http"), linkText.slice(0, 40) + "…");

  // ---------- استفاده از لینک ----------
  const resetContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const resetPage = await resetContext.newPage();
  await resetPage.goto(linkText, { waitUntil: "networkidle" });
  check("reset page h1", (await resetPage.locator("h1").count()) === 1);
  await resetPage.fill("#password", NEW_PASSWORD);
  await resetPage.click('button[type="submit"]');
  await resetPage.waitForTimeout(1500);
  const resetText = await resetPage.locator("body").innerText();
  check("reset success message", resetText.includes("رمز عبور تغییر کرد"));

  // نشست قبلی (ادمین) باید پس از تغییر رمز بی‌اعتبار شود
  await admin.goto(`${BASE}/admin/password-resets`, { waitUntil: "domcontentloaded" });
  await admin.waitForTimeout(1000);
  check(
    "old session invalidated after password reset",
    admin.url().includes("/login") || (await admin.locator("body").innerText()).includes("ورود")
  );

  // ورود با رمز جدید
  const loginContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const loginPage = await loginContext.newPage();
  await loginPage.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await loginPage.fill("#login-email", TEST_EMAIL);
  await loginPage.fill("#login-password", NEW_PASSWORD);
  await loginPage.click('button[type="submit"]');
  await loginPage.waitForURL(/\/$/, { timeout: 20000 });
  check("login with new password", loginPage.url().endsWith("/"));

  // استفادهٔ دوباره از همان لینک
  const reuseContext = await browser.newContext();
  const reuse = await reuseContext.newPage();
  await reuse.goto(linkText, { waitUntil: "networkidle" });
  await reuse.fill("#password", "Another-Pass-123");
  await reuse.click('button[type="submit"]');
  await reuse.waitForTimeout(1200);
  check(
    "reset link reuse rejected",
    (await reuse.locator("body").innerText()).includes("معتبر نیست")
  );

  // استفاده پس از انقضا
  const expiredToken = `expired-${Date.now()}`;
  const crypto = await import("node:crypto");
  const expiredHash = crypto.createHash("sha256").update(expiredToken).digest("hex");
  const testUser = await prisma.user.findUnique({ where: { email: TEST_EMAIL } });
  await prisma.passwordReset.create({
    data: {
      userId: testUser.id,
      tokenHash: expiredHash,
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  const expiredContext = await browser.newContext();
  const expired = await expiredContext.newPage();
  await expired.goto(`${BASE}/reset-password?token=${expiredToken}`, {
    waitUntil: "networkidle",
  });
  await expired.fill("#password", "Another-Pass-456");
  await expired.click('button[type="submit"]');
  await expired.waitForTimeout(1200);
  check(
    "expired reset link rejected",
    (await expired.locator("body").innerText()).includes("معتبر نیست")
  );

  // حفظ مقدار فیلد پس از خطای سرور (B-04)
  const persistContext = await browser.newContext();
  const persist = await persistContext.newPage();
  await persist.goto(`${BASE}/reset-password?token=INVALID-TOKEN`, { waitUntil: "networkidle" });
  await persist.fill("#password", "Persist-Pass-123");
  await persist.click('button[type="submit"]');
  await persist.waitForTimeout(1200);
  check(
    "password field keeps value after server error",
    (await persist.locator("#password").inputValue()) === "Persist-Pass-123"
  );

  // ---------- عرض‌های موبایل ----------
  for (const width of [390, 320]) {
    const mobile = await browser.newContext({ viewport: { width, height: 844 } });
    const mp = await mobile.newPage();
    for (const path of ["/login", "/register", "/forgot-password"]) {
      await mp.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
      check(`no horizontal overflow ${width}px ${path}`, await noHorizontalOverflow(mp));
    }
    await mobile.close();
  }

  // ---------- axe-style checks (بدون شبکه) ----------
  const a11y = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ap = await a11y.newPage();
  await ap.goto(`${BASE}/register`, { waitUntil: "networkidle" });
  const linkInfo = await ap.evaluate(() => {
    const a = [...document.querySelectorAll("main p a")].find(
      (x) => x.textContent?.trim() === "ورود"
    );
    if (!a) return null;
    const s = getComputedStyle(a);
    return { decoration: s.textDecorationLine, outline: s.outlineStyle };
  });
  check("inline login link underlined", Boolean(linkInfo?.decoration?.includes("underline")));
  check("register landmarks", (await ap.locator("main").count()) === 1);
  await a11y.close();

  await browser.close();

  // پاک‌سازی حساب‌های آزمایشی این اجرا و اجراهای قبلی
  const testUsers = await prisma.user.findMany({
    where: { email: { startsWith: "v162-" } },
    select: { id: true },
  });
  await prisma.passwordResetRequest.deleteMany({
    where: { email: { startsWith: "v162-" } },
  });
  for (const u of testUsers) {
    await prisma.passwordReset.deleteMany({ where: { userId: u.id } });
    await prisma.user.delete({ where: { id: u.id } });
  }
  await prisma.$disconnect();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) {
    console.log("FAILED:", failed.map((f) => f.name).join(" | "));
    process.exitCode = 1;
  }
  fs.writeFileSync("/tmp/v162-results.json", JSON.stringify({ TEST_EMAIL, results }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
