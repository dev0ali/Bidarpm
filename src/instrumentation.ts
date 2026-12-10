/**
 * اجرای یک‌باره هنگام بالا آمدن سرور Next (هم dev و هم production/standalone).
 *
 * پیش از بارگذاری ماژول‌های برنامه (و در نتیجه پیش از ساخته‌شدن PrismaClient
 * در src/lib/db.ts)، از قابل نوشتن بودن دیتابیس SQLite و وضعیت ذخیره‌سازی
 * مطمئن می‌شویم:
 * ۱) اگر محل دیتابیس قابل نوشتن است، فقط وضعیت ذخیره‌سازی در لاگ ثبت می‌شود.
 * ۲) اگر فقط-خواندنی است، مطابق src/lib/db-writable.ts ابتدا محل پایدار
 *    جایگزین می‌شود (و فقط در نبود آن، محل موقت — با اعلام صادقانه).
 * ۳) اگر فایل دیتابیس موجود در محل جایگزین ناسالم باشد، برای حفظ داده‌ها
 *    راه‌اندازی با پیام واضح متوقف می‌شود (بدون بازنویسی یا Seed مجدد).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  try {
    const {
      loadRuntimeEnvFiles,
      ensureRuntimeAuthSecret,
      ensureRuntimeEncKey,
    } = await import("./lib/runtime-env");
    loadRuntimeEnvFiles();
    ensureRuntimeAuthSecret();
    ensureRuntimeEncKey();

    const { ensureWritableSqlite, getStorageStatus } = await import(
      "./lib/db-writable"
    );
    ensureWritableSqlite();

    const { db } = await import("./lib/db");
    const { ensureSqliteSchemaReady } = await import("./lib/db-bootstrap");
    await ensureSqliteSchemaReady(db).catch((err) => {
      console.warn("[db-bootstrap] failed to initialize SQLite schema:", err);
    });

    const status = getStorageStatus();
    if (status.level === "persistent") {
      console.log(`[storage] ${status.label}`);
    } else {
      console.warn(`[storage] ${status.label}`);
      console.warn(`[storage] ${status.detail}`);
    }

    // BDR-169-03 (v1.6.9): پاکسازی bucketهای منقضی محدودسازی نرخ در راه‌اندازی سرور.
    await import("./lib/rate-limit")
      .then((m) => m.cleanupOldBuckets())
      .catch(() => undefined);
  } catch (err) {
    if (
      err instanceof Error &&
      (err as { fatal?: unknown }).fatal === true
    ) {
      // خطای مهلک سلامت دیتابیس: ادامهٔ راه‌اندازی یعنی خطر از دست رفتن
      // یا بازنویسی داده؛ توقف با پیام واضح و راه بازیابی.
      console.error(`[storage] راه‌اندازی متوقف شد: ${err.message}`);
      const nodeProc = Reflect.get(globalThis, "process") as
        | { exit?: (code?: number) => never }
        | undefined;
      nodeProc?.exit?.(1);
    }
    // سایر خطاهای این گارد هرگز نباید راه‌اندازی سرور را متوقف کند.
    console.warn("[instrumentation] بررسی دیتابیس قابل نوشتن انجام نشد:", err);
  }
}
