import { db } from "@/lib/db";

/** خواندن تنظیم عمومی سامانه (AppSetting) با مقدار پیش‌فرض. */
export async function getSetting(key: string, fallback: string): Promise<string> {
  try {
    const row = await db.appSetting.findUnique({ where: { key } });
    return row?.value ?? fallback;
  } catch (err) {
    console.error(`[settings] failed to read "${key}":`, err);
    return fallback;
  }
}

/** ذخیرهٔ تنظیم عمومی (upsert). */
export async function setSetting(key: string, value: string): Promise<void> {
  await db.appSetting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}

/** آیا ساخت پروژه توسط اعضای عادی مجاز است؟ (پیش‌فرض: بله) */
export async function allowMemberProjectCreation(): Promise<boolean> {
  return (await getSetting("ALLOW_MEMBER_PROJECT_CREATION", "true")) === "true";
}

/**
 * ثبت‌نام عمومی — v1.6.4 (B164-08): حساب‌ها را مدیر سامانه می‌سازد.
 * ثبت‌نام عمومی به‌صورت پیش‌فرض غیرفعال است و فقط با تنظیم
 * `REGISTRATION_ENABLED=true` در پنل مدیریت فعال می‌شود.
 */
export async function isRegistrationEnabled(): Promise<boolean> {
  return (await getSetting("REGISTRATION_ENABLED", "false")) === "true";
}

/** محدودیت‌های بارگذاری فایل — از یک منبع واحد خوانده می‌شوند (بخش ۲۹.۲ سند). */
export async function fileLimits(): Promise<{
  maxFileMb: number;
  maxArchiveMb: number;
  maxPerMessage: number;
}> {
  const readBoundedInt = async (
    key: string,
    fallback: number,
    minimum: number,
    maximum: number
  ): Promise<number> => {
    const raw = Number(await getSetting(key, String(fallback)));
    if (!Number.isFinite(raw)) return fallback;
    return Math.min(maximum, Math.max(minimum, Math.floor(raw)));
  };

  return {
    // Admin settings are configuration, not trusted input. Keep hard ceilings
    // even if a corrupted or manipulated DB value is present.
    maxFileMb: await readBoundedInt("MAX_FILE_MB", 25, 1, 100),
    maxArchiveMb: await readBoundedInt("MAX_ARCHIVE_MB", 50, 1, 100),
    maxPerMessage: await readBoundedInt("MAX_FILES_PER_MESSAGE", 10, 1, 20),
  };
}

/**
 * کانال پشتیبانی سازمان برای نمایش در صفحهٔ بازیابی رمز — v1.6.8 (BDR-01).
 * مقدار می‌تواند ایمیل، شمارهٔ تماس یا نشانی پیام‌رسان باشد؛ خالی یعنی
 * فقط مسیر «ثبت درخواست در سامانه» نمایش داده می‌شود.
 */
export async function getSupportContact(): Promise<string> {
  return (await getSetting("SUPPORT_CONTACT", "")).trim();
}

/** اعتبارسنجی و پاکسازی مقدار واردشدهٔ مدیر برای کانال پشتیبانی. */
export function sanitizeSupportContact(raw: string): string {
  return raw.trim().slice(0, 200);
}

/** تولید کد کوتاه یکتای پروژه (مثل BDR-1042). */
export async function generateProjectCode(): Promise<string> {
  const count = await db.project.count();
  for (let i = 0; i < 20; i++) {
    const candidate = `BDR-${1000 + count + 1 + i}`;
    const clash = await db.project.findFirst({ where: { code: candidate } });
    if (!clash) return candidate;
  }
  return `BDR-${Date.now().toString(36).toUpperCase()}`;
}
