import crypto from "node:crypto";
import { db } from "@/lib/db";

/**
 * محدودسازی نرخ پایدار — v1.6.9 (BDR-169-03)
 *
 * شمارنده‌ها به‌جای Map در حافظهٔ فرایند، در جدول `RateLimitBucket` ذخیره می‌شوند؛
 * در نتیجه با ری‌استارت سرور (حتی kill -9) صفر نمی‌شوند.
 * کلید (IP/ایمیل/…) فقط به‌صورت sha256 در دیتابیس ذخیره می‌شود تا ایمیل یا IP خام
 * در دیتابیس نماند. رفتار fail-closed حفظ شده است: در خطای ذخیره‌ساز یا پنجرهٔ
 * پر، `ok: false` برمی‌گردد.
 *
 * امضای تابع عمداً حفظ شده است `(key, limit, windowMs)`؛ فقط خروجی Promise است.
 */

export type RateLimitResult = { ok: boolean; retryAfterSec: number };

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

function toFaDigits(value: number): string {
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

/** تبدیل مدت انتظار به متن فارسی روشن برای پیام محدودیت نرخ. */
export function formatRetryAfterFa(retryAfterSec: number): string {
  if (!Number.isFinite(retryAfterSec) || retryAfterSec <= 0) {
    return "چند لحظه";
  }
  const sec = Math.ceil(retryAfterSec);
  if (sec < 60) {
    return `${toFaDigits(sec)} ثانیه`;
  }
  const minutes = Math.ceil(sec / 60);
  return `${toFaDigits(minutes)} دقیقه`;
}

/** حذف bucketهای منقضی (قدیمی‌تر از ۲ ساعت) — در راه‌اندازی سرور و به‌صورت موردی. */
export async function cleanupOldBuckets(
  maxAgeMs: number = 2 * 60 * 60 * 1000
): Promise<number> {
  try {
    const result = await db.rateLimitBucket.deleteMany({
      where: { updatedAt: { lt: new Date(Date.now() - maxAgeMs) } },
    });
    return result.count;
  } catch (error) {
    console.error("[rate-limit] cleanup failed:", error);
    return 0;
  }
}

function hashKey(key: string): string {
  return crypto.createHash("sha256").update(key, "utf8").digest("hex");
}

const CLEANUP_INTERVAL_MS = 60_000;
let lastCleanupAt = 0;

/** پاکسازی سبک و کم‌بسامد bucketهای قدیمی (حداکثر یک‌بار در دقیقه). */
async function maybeCleanup(now: number): Promise<void> {
  if (now - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = now;
  await cleanupOldBuckets();
}

export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const safeKey = String(key || "unknown").slice(0, 256);
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 1;
  const safeWindow = Number.isFinite(windowMs)
    ? Math.max(1_000, Math.floor(windowMs))
    : 60_000;

  try {
    const keyHash = hashKey(safeKey);
    const existing = await db.rateLimitBucket.findUnique({ where: { keyHash } });
    const windowStartMs = existing ? existing.windowStart.getTime() : 0;
    const windowExpired = !existing || windowStartMs + safeWindow <= now;

    if (windowExpired) {
      // پنجرهٔ تازه: شمارنده از یک شروع می‌شود
      await db.rateLimitBucket.upsert({
        where: { keyHash },
        create: { keyHash, windowStart: new Date(now), count: 1, blockedUntil: null },
        update: { windowStart: new Date(now), count: 1, blockedUntil: null },
      });
      await maybeCleanup(now);
      return { ok: true, retryAfterSec: 0 };
    }

    if (existing.blockedUntil && existing.blockedUntil.getTime() > now) {
      await maybeCleanup(now);
      return {
        ok: false,
        retryAfterSec: Math.max(
          1,
          Math.ceil((existing.blockedUntil.getTime() - now) / 1000)
        ),
      };
    }

    if (existing.count >= safeLimit) {
      const blockedUntil = new Date(windowStartMs + safeWindow);
      await db.rateLimitBucket.update({
        where: { keyHash },
        data: { blockedUntil },
      });
      await maybeCleanup(now);
      return {
        ok: false,
        retryAfterSec: Math.max(1, Math.ceil((blockedUntil.getTime() - now) / 1000)),
      };
    }

    // افزایش اتمیک شمارنده؛ اگر هم‌زمان پنجره پر شده باشد، درخواست رد می‌شود
    const updated = await db.rateLimitBucket.updateMany({
      where: { keyHash, count: { lt: safeLimit } },
      data: { count: { increment: 1 } },
    });
    await maybeCleanup(now);
    if (updated.count === 1) return { ok: true, retryAfterSec: 0 };

    const blockedUntil = new Date(windowStartMs + safeWindow);
    await db.rateLimitBucket
      .update({ where: { keyHash }, data: { blockedUntil } })
      .catch(() => undefined);
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((blockedUntil.getTime() - now) / 1000)),
    };
  } catch (error) {
    console.error("[rate-limit] failed:", error);
    // fail-closed: خطای ذخیره‌ساز نباید مسیر محافظت‌شده را باز بگذارد
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil(safeWindow / 1000)) };
  }
}
