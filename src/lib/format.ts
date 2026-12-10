// قالب‌بندی تاریخ و اعداد به فارسی
// تاریخ‌ها در دیتابیس میلادی/استاندارد ذخیره می‌شوند و فقط در رابط کاربری به شمسی تبدیل می‌شوند.

export const APP_TIMEZONE =
  process.env.NEXT_PUBLIC_APP_TIMEZONE || process.env.APP_TIMEZONE || "Asia/Tehran";

const faShortDate = new Intl.DateTimeFormat("fa-IR", {
  day: "numeric",
  month: "long",
  timeZone: APP_TIMEZONE,
});

/** تاریخ شمسی کوتاه مانند «۱۸ آذر» — BDR-169-44: ردیف‌های «وظایف پیش‌رو». */
export function formatJalaliShort(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return faShortDate.format(date);
}

export function formatTimezoneLabel(tz: string = APP_TIMEZONE): string {
  if (tz === "Asia/Tehran") return "تهران (Asia/Tehran)";
  return tz;
}

const faDate = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeZone: APP_TIMEZONE,
});

const faLongDate = new Intl.DateTimeFormat("fa-IR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: APP_TIMEZONE,
});

const faDateTime = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIMEZONE,
});

export function formatJalaliLong(d: Date | string | null | undefined = new Date()): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return faLongDate.format(date);
}

const faTime = new Intl.DateTimeFormat("fa-IR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: APP_TIMEZONE,
});

export function getZonedYmd(
  d: Date | string,
  timeZone: string = APP_TIMEZONE
): { year: number; month: number; day: number } | null {
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

export function formatIsoDateInput(
  d: Date | string | null | undefined,
  timeZone: string = APP_TIMEZONE
): string {
  if (!d) return "";
  const ymd = getZonedYmd(d, timeZone);
  if (!ymd) return "";
  return `${ymd.year}-${String(ymd.month).padStart(2, "0")}-${String(ymd.day).padStart(2, "0")}`;
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return faDate.format(date);
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return faDateTime.format(date);
}

export function formatTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return faTime.format(date);
}

export function formatRelative(
  d: Date | string | null | undefined,
  now: Date = new Date()
): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  const diff = now.getTime() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "همین حالا";
  if (minutes < 60) return `${faNum(minutes)} دقیقه پیش`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${faNum(hours)} ساعت پیش`;
  const days = Math.round(hours / 24);
  // BDR-169-32: تاریخ نسبی فقط تا ۷ روز؛ بعد از آن تاریخ کامل شمسی.
  if (days <= 7) return `${faNum(days)} روز پیش`;
  return formatDate(date);
}

/**
 * تبدیل ارقام فارسی (۰-۹) و عربی (٠-٩) ورودی کاربر به لاتین (BDR-169-32).
 * برای فرم‌هایی است که ورودی عددی می‌گیرند تا «۱۴۰۵» هم پذیرفته شود.
 */
export function normalizeDigitsToLatin(input: string): string {
  return input
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

const faNumberFormat = new Intl.NumberFormat("fa-IR");

export function faNum(n: number | string): string {
  const value = typeof n === "string" ? Number(n) : n;
  if (Number.isNaN(value)) return String(n);
  return faNumberFormat.format(value);
}

/** تابع واحد نمایش همهٔ اعداد (BDR-169-32): ارقام فارسی + جداکنندهٔ هزارگان. */
export const formatNumber = faNum;

/** درصد به شکل «٪۶۵» — علامت قبل از عدد در RTL (BDR-169-32). */
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `٪${faNum(Math.max(0, Math.min(100, Math.round(value))))}`;
}

export function daysUntil(
  d: Date | string | null | undefined,
  now: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): number | null {
  if (!d) return null;
  const targetYmd = getZonedYmd(d, timeZone);
  const nowYmd = getZonedYmd(now, timeZone);
  if (!targetYmd || !nowYmd) return null;
  const targetUtc = Date.UTC(targetYmd.year, targetYmd.month - 1, targetYmd.day);
  const startUtc = Date.UTC(nowYmd.year, nowYmd.month - 1, nowYmd.day);
  return Math.round((targetUtc - startUtc) / 86400000);
}

export function deadlineLabel(
  d: Date | string | null | undefined,
  now: Date = new Date()
): {
  text: string;
  tone: "muted" | "warn" | "danger" | "ok";
} {
  const days = daysUntil(d, now);
  if (days === null) return { text: "بدون موعد", tone: "muted" };
  if (days < 0) return { text: `${faNum(Math.abs(days))} روز گذشته`, tone: "danger" };
  if (days === 0) return { text: "امروز", tone: "warn" };
  if (days <= 3) return { text: `${faNum(days)} روز مانده`, tone: "warn" };
  return { text: `${faNum(days)} روز مانده`, tone: "ok" };
}

// تاریخ امروز به‌صورت ISO برای مقدار پیش‌فرض فرم‌ها (YYYY-MM-DD) در منطقه زمانی برنامه
export function todayIsoDate(now: Date = new Date(), timeZone: string = APP_TIMEZONE): string {
  const ymd = getZonedYmd(now, timeZone);
  if (!ymd) return new Date().toISOString().slice(0, 10);
  return `${ymd.year}-${String(ymd.month).padStart(2, "0")}-${String(ymd.day).padStart(2, "0")}`;
}

/**
 * تبدیل ورودی تاریخ فرم (YYYY-MM-DD) به Date استاندارد روی ساعت ۱۲:۰۰ UTC
 * تا در هیچ منطقهٔ زمانی با خطای یک‌روزه (شب/نیمه‌شب) جابه‌جا نشود.
 */
export function isoToDate(input: string | null | undefined): Date | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  const dateOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    const parsed = new Date(`${y}-${m}-${d}T12:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** نمایش خوانای حجم فایل (v1.5). */
export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  return `${(bytes / 1024 / 1024).toFixed(1)} مگابایت`;
}
