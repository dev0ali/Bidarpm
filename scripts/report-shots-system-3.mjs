// Third pass: dialogs that need an extra click
import { chromium } from "playwright";
const BASE = "http://127.0.0.1:3100";
const OUT = "/home/z/my-project/scripts/report-assets/system";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill("#email", "dev@example.com");
await page.fill("#password", process.env.QA_DEV_PASSWORD ?? "");
await page.click('button[type="submit"]');
await page.waitForTimeout(3000);

async function shot(name) {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot", name);
}

// performance report (after submit)
await page.goto(`${BASE}/people`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /عملکرد فرد/ }).first().click();
await page.waitForTimeout(1200);
await page.getByRole("button", { name: /نمایش گزارش/ }).click();
await shot("31-person-performance");

// teams manager + cross-team grants
await page.goto(`${BASE}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=settings`, { waitUntil: "networkidle" });
await page.getByText("تیم‌های پروژه", { exact: true }).first().scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await shot("50-project-teams-settings");
await page.getByText("دسترسی بین تیم‌ها", { exact: true }).first().scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await shot("53-cross-team-grants");

// admin create user
await page.goto(`${BASE}/admin/users`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /ساخت کاربر/ }).first().click();
await shot("49-admin-user-create");

// new project wizard step 1 -> step 2 (fill minimal)
await page.goto(`${BASE}/projects/new`, { waitUntil: "networkidle" });
try {
  await page.locator('input[name="name"], #name').first().fill("پروژه نمونه گزارش");
  const next = page.getByRole("button", { name: /مرحله بعد|ادامه/ }).first();
  if (await next.count()) {
    await next.click();
    await shot("54-project-wizard-members");
  }
} catch (e) {
  console.log("wizard step2 skipped", e.message);
}

// automations card in project settings? check text
await page.goto(`${BASE}/projects/cmx7fpjqy0003oxlsuoxrgnpf?tab=settings`, { waitUntil: "networkidle" });
try {
  const auto = page.getByText(/قواعد اتوماسیون|اتوماسیون/).first();
  if (await auto.count()) {
    await auto.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await shot("55-automations");
  }
} catch (e) {
  console.log("automations skipped", e.message);
}

await browser.close();
console.log("DONE3");
