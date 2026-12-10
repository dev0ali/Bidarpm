import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

/**
 * وضعیت ذخیره‌سازی دادهٔ سامانه — از بررسی واقعی زمان اجرا به دست می‌آید
 * و هیچ‌گاه مقدار ثابت/دستی نیست.
 */
export type StorageLevel = "persistent" | "temporary" | "readonly";

export interface StorageStatus {
  level: StorageLevel;
  /** برچسب کوتاه فارسی برای کاربر — بدون مسیر یا جزئیات فنی */
  label: string;
  /** توضیح سادهٔ فارسی */
  detail: string;
}

/**
 * خطای مهلک سلامت دیتابیس: فایل موجود در محل ذخیره‌سازی ناسالم است؛
 * برای حفظ داده‌ها بازنویسی نمی‌شود و راه‌اندازی با پیام واضح متوقف می‌شود.
 */
export class StorageFatalError extends Error {
  readonly fatal = true;
}

const SQLITE_HEADER = "SQLite format 3\u0000";

const STATUS_TEXT: Record<StorageLevel, { label: string; detail: string }> = {
  persistent: {
    label: "ذخیره‌سازی فعال و پایدار",
    detail:
      "داده‌های سامانه در محل ذخیره‌سازی دائمی و قابل نوشتن ثبت می‌شود و پس از راه‌اندازی مجدد و انتشار نسخهٔ جدید باقی می‌ماند.",
  },
  temporary: {
    label: "ذخیره‌سازی موقت — اطلاعات ممکن است پس از راه‌اندازی مجدد باقی نمانند",
    detail:
      "در این محیط فقط پوشهٔ موقت سیستم برای نوشتن در دسترس است و داده‌ها ماندگار نیستند. برای نگهداری دائمی، اتصال یک دیسک/Volume پایدار و تنظیم متغیر محیطی DATABASE_URL (یا BEIDAR_DATA_DIR) از سوی مدیر استقرار لازم است.",
  },
  readonly: {
    label: "ذخیره‌سازی در دسترس نیست",
    detail:
      "سامانه به هیچ محل قابل نوشتن برای دیتابیس دسترسی ندارد؛ عملیات ذخیره‌سازی انجام نمی‌شود و در صورت تلاش، خطای واضح به کاربر نمایش داده می‌شود. برای رفع، مسیر دیتابیس قابل نوشتن باید از طریق متغیر محیطی DATABASE_URL تنظیم شود.",
  },
};

/**
 * گارد قابل نوشتن بودن دیتابیس SQLite (نسخهٔ ۱.۳.۱ — ذخیره‌سازی پایدار در اولویت).
 *
 * ۱) اگر مسیر دیتابیس قابل نوشتن است، هیچ کاری نمی‌کند (حالت عادی).
 * ۲) اگر فقط-خواندنی است، در اولویت یک محل «پایدار» برای نسخهٔ قابل نوشتن
 *    بررسی می‌شود: ابتدا BEIDAR_DATA_DIR (اعلام‌شدهٔ مدیر استقرار)، سپس
 *    پوشهٔ «runtime» کنار خود فایل دیتابیس. فقط در نبود هر دو، پوشهٔ موقت
 *    سیستم به‌عنوان آخرین چاره استفاده می‌شود و وضعیت به‌صراحت «موقت»
 *    گزارش می‌شود تا موفقیت کاذب نمایش داده نشود.
 * ۳) کپی اتمیک و idempotent است: نسخهٔ موجود سالم هرگز بازنویسی یا دوباره
 *    Seed نمی‌شود؛ نسخهٔ ناسالم بازنویسی نمی‌شود و راه‌اندازی با خطای واضح
 *    متوقف می‌شود.
 * ۴) مجوز فایل‌ها ۶۰۰ و پوشه‌ها ۷۰۰ است (بدون ۶۶۶/۷۷۷).
 */
export function ensureWritableSqlite(): void {
  const raw = process.env.DATABASE_URL?.trim();
  if (raw && !raw.startsWith("file:")) return;

  let dbPath = raw ? fileUrlToAbsolutePath(raw) : null;
  if (!dbPath || !fs.existsSync(/*turbopackIgnore: true*/ dbPath)) {
    const existing = resolveSqliteDbPath({ url: raw });
    if (existing) {
      dbPath = existing;
      process.env.DATABASE_URL = `file:${dbPath}`;
    } else if (!dbPath) {
      dbPath = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "db", "custom.db");
      process.env.DATABASE_URL = `file:${dbPath}`;
    }
  }

  if (!dbPath) return;

  if (isSqliteWritable(dbPath)) return; // حالت عادی: مسیر اصلی قابل نوشتن است.

  // خاموش‌کردن صریح جایگزین‌سازی توسط مدیر استقرار؛ نوشتن‌ها صادقانه خطا می‌خورند.
  if (process.env.BEIDAR_STORAGE_FALLBACK === "off") {
    console.error(
      "[storage] دیتابیس فقط-خواندنی است و ساخت نسخهٔ جایگزین با " +
        "BEIDAR_STORAGE_FALLBACK=off غیرفعال شده است؛ عملیات نوشتن با خطای واضح شکست می‌خورند."
    );
    return;
  }

  const tag = crypto.createHash("sha1").update(dbPath).digest("hex").slice(0, 10);

  for (const candidate of fallbackCandidates(dbPath)) {
    const target = tryPrepareFallback(candidate.dir, tag, dbPath);
    if (!target) continue;

    process.env.DATABASE_URL = `file:${target}`;
    if (candidate.level === "persistent") {
      console.warn(
        `[storage] دیتابیس فقط-خواندنی بود؛ نسخهٔ قابل نوشتن در محل پایدار ساخته و فعال شد ` +
          "(داده‌های این نسخه پس از راه‌اندازی مجدد باقی می‌مانند و از دیتابیس بسته‌بندی‌شده دوباره جایگزین نمی‌شوند)."
      );
    } else {
      console.warn(
        "[storage] هیچ محل پایدار قابل نوشتنی در دسترس نبود؛ نسخهٔ قابل نوشتن فقط در " +
          "پوشهٔ موقت سیستم ساخته شد — وضعیت ذخیره‌سازی: موقت (ماندگاری تضمین نمی‌شود)."
      );
    }
    return;
  }

  console.error(
    "[storage] هیچ محل قابل نوشتنی برای دیتابیس پیدا نشد؛ عملیات نوشتن با خطای واضح شکست می‌خورند."
  );
}

/**
 * وضعیت واقعی ذخیره‌سازی در همین لحظه — برای لاگ راه‌اندازی و نمایش در UI.
 * همیشه از بررسی زندهٔ مسیر و قابل نوشتن بودن به دست می‌آید.
 */
export function getStorageStatus(): StorageStatus {
  let dbPath: string | null = null;
  const raw = process.env.DATABASE_URL;
  if (raw && raw.startsWith("file:")) {
    dbPath = fileUrlToAbsolutePath(raw);
  }
  // همان پیش‌فرض src/lib/db.ts هنگام نبود DATABASE_URL
  if (!dbPath) dbPath = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "db", "custom.db");

  if (isUnderSystemTemp(dbPath)) {
    return { level: "temporary", ...STATUS_TEXT.temporary };
  }
  return isSqliteWritable(dbPath)
    ? { level: "persistent", ...STATUS_TEXT.persistent }
    : { level: "readonly", ...STATUS_TEXT.readonly };
}

/** فهرست محل‌های جایگزین به ترتیب اولویت: پایدارها ابتدا، موقت در آخر. */
function fallbackCandidates(
  dbPath: string
): { dir: string; level: StorageLevel }[] {
  const list: { dir: string; level: StorageLevel }[] = [];

  // ۱) محل اعلام‌شدهٔ مدیر استقرار (دیسک/Volume پایدار متصل‌شده).
  const declared = process.env.BEIDAR_DATA_DIR;
  if (declared) list.push({ dir: declared, level: "persistent" });

  // ۲) پوشهٔ runtime کنار خود فایل دیتابیس؛ در محیطی که پوشهٔ پروژه
  //    پایدار است (مثل همین سندباکس) این مسیر هم پایدار است.
  list.push({ dir: path.join(path.dirname(dbPath), "runtime"), level: "persistent" });

  // ۳) آخرین چاره: پوشهٔ موقت سیستم — ناپایدار؛ صادقانه گزارش می‌شود.
  list.push({
    dir: path.join(os.tmpdir(), "beidar-project-management-db"),
    level: "temporary",
  });

  return list;
}

/**
 * آماده‌سازی محل جایگزین؛ در صورت موفقیت مسیر فایل قابل نوشتن را
 * برمی‌گرداند و در صورت عدم امکان، null.
 */
function tryPrepareFallback(
  dir: string,
  tag: string,
  sourceDbPath: string
): string | null {
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

    // بررسی واقعی قابل نوشتن بودن پوشه پیش از هر کپی.
    const probe = path.join(dir, `.write-probe-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, "");
    fs.unlinkSync(probe);

    const target = path.join(dir, `${tag}-custom.db`);

    if (fs.existsSync(target)) {
      // اجرای idempotent: نسخهٔ موجود سالم است؟ هرگز بازنویسی/Seed نشود.
      if (!looksLikeHealthySqlite(target)) {
        throw new StorageFatalError(
          "فایل دیتابیس موجود در محل ذخیره‌سازی جایگزین ناسالم است. " +
            "برای حفظ داده‌های باقی‌مانده بازنویسی نمی‌شود. برای بازیابی، آخرین نسخهٔ پشتیبان را از " +
            "prisma/backups بازگردانی کنید و سپس مسیر دیتابیس را با متغیر محیطی DATABASE_URL تنظیم نمایید."
        );
      }
      return isSqliteWritable(target) ? target : null;
    }

    if (!fs.existsSync(/*turbopackIgnore: true*/ sourceDbPath)) {
      return target;
    }

    // کپی اتمیک: ابتدا فایل موقت، سپس تغییر نام؛ همراه فایل‌های جانبی WAL/SHM/Journal.
    for (const ext of ["", "-wal", "-shm", "-journal"]) {
      const src = sourceDbPath + ext;
      if (!fs.existsSync(/*turbopackIgnore: true*/ src)) continue;
      const tmpCopy = path.join(dir, `${tag}-custom${ext}.copy-${process.pid}-${Date.now()}`);
      fs.copyFileSync(/*turbopackIgnore: true*/ src, /*turbopackIgnore: true*/ tmpCopy);
      // مجوز حداقلی به‌جای ۶۶۶ نسخهٔ ۱.۳.۰.
      fs.chmodSync(/*turbopackIgnore: true*/ tmpCopy, 0o600);
      fs.renameSync(/*turbopackIgnore: true*/ tmpCopy, /*turbopackIgnore: true*/ target + ext);
    }

    if (!fs.existsSync(/*turbopackIgnore: true*/ target) || !looksLikeHealthySqlite(target)) return null;
    return isSqliteWritable(target) ? target : null;
  } catch (err) {
    if (err instanceof StorageFatalError) throw err;
    return null;
  }
}

export interface ResolveSqliteDbPathOptions {
  url?: string;
  cwd?: string;
  dataDir?: string;
  existsSync?: (targetPath: string) => boolean;
}

function stripFileScheme(url: string): string | null {
  if (!url.startsWith("file:")) return null;
  let value = url.slice("file:".length);
  const queryIndex = value.indexOf("?");
  if (queryIndex !== -1) value = value.slice(0, queryIndex);
  const hashIndex = value.indexOf("#");
  if (hashIndex !== -1) value = value.slice(0, hashIndex);
  if (value.startsWith("///")) {
    value = value.slice(2);
  }
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * یافتن مسیر واقعی فایل SQLite فعال با پشتیبانی از پارامترهای کوئری، مسیر نسبی
 * (هم نسبت به ریشه و هم prisma/)، پوشهٔ standalone و پیش‌فرض‌های سامانه.
 */
export function resolveSqliteDbPath(
  options: ResolveSqliteDbPathOptions = {}
): string | null {
  const url = (options.url ?? process.env.DATABASE_URL ?? "").trim();
  const cwd = options.cwd ?? process.cwd();
  const dataDir =
    options.dataDir ??
    process.env.BEIDAR_DATA_DIR ??
    process.env.BIDAR_DATA_DIR ??
    "";
  const exists = options.existsSync ?? fs.existsSync;

  if (url && !url.startsWith("file:")) {
    return null;
  }

  const candidates: string[] = [];
  const pushUnique = (candidate: string) => {
    const normalized = path.normalize(candidate);
    if (!candidates.includes(normalized)) candidates.push(normalized);
  };

  if (url.startsWith("file:")) {
    const rawPath = stripFileScheme(url);
    if (rawPath) {
      if (path.isAbsolute(rawPath)) {
        pushUnique(rawPath);
        const base = path.basename(rawPath);
        let dir = cwd;
        for (let depth = 0; depth < 3; depth++) {
          pushUnique(path.resolve(/*turbopackIgnore: true*/ dir, "db", base));
          const parent = path.dirname(dir);
          if (parent === dir) break;
          dir = parent;
        }
      } else {
        let dir = cwd;
        for (let depth = 0; depth < 3; depth++) {
          pushUnique(path.resolve(/*turbopackIgnore: true*/ dir, rawPath));
          pushUnique(
            path.resolve(/*turbopackIgnore: true*/ dir, "prisma", rawPath)
          );
          const parent = path.dirname(dir);
          if (parent === dir) break;
          dir = parent;
        }
      }
    }
  }

  let dir = cwd;
  for (let depth = 0; depth < 3; depth++) {
    pushUnique(path.resolve(/*turbopackIgnore: true*/ dir, "db", "custom.db"));
    pushUnique(path.resolve(/*turbopackIgnore: true*/ dir, "prisma", "dev.db"));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  if (dataDir) {
    pushUnique(path.resolve(/*turbopackIgnore: true*/ dataDir, "custom.db"));
  }

  for (const candidate of candidates) {
    try {
      if (exists(candidate)) return candidate;
    } catch {
      // مسیر غیرقابل دسترس را رد کن و بعدی را بررسی کن.
    }
  }

  return null;
}

/** تبدیل file: URL رشته‌ای به مسیر مطلق فایل (پشتیبانی از مسیر نسبی هم). */
function fileUrlToAbsolutePath(raw: string): string | null {
  const value = stripFileScheme(raw);
  if (!value) return null;

  const isAbsolute = path.isAbsolute(value);
  if (!isAbsolute) {
    // مسیر نسبی نسبت به پوشهٔ جاری فرایند حل می‌شود.
    return path.resolve(/*turbopackIgnore: true*/ process.cwd(), value);
  }
  return value;
}

/**
 * بررسی واقعیِ قابل نوشتن بودن:
 * - باز کردن فایل در حالت الحاق (بدون تغییر محتوا)
 * - امکان ساخت فایل موقت در همان پوشه (برای فایل‌های Journal/WAL)
 */
export function isSqliteWritable(dbPath: string): boolean {
  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true, mode: 0o700 });
    }

    if (fs.existsSync(/*turbopackIgnore: true*/ dbPath)) {
      const fd = fs.openSync(/*turbopackIgnore: true*/ dbPath, "a");
      fs.closeSync(fd);
    }

    const probe = path.join(
      dir,
      `.db-write-probe-${process.pid}-${Date.now()}`
    );
    fs.writeFileSync(/*turbopackIgnore: true*/ probe, "");
    fs.unlinkSync(/*turbopackIgnore: true*/ probe);
    return true;
  } catch {
    return false;
  }
}

/** بررسی اولیهٔ سلامت فایل SQLite: سرآیند درست و حجم معنادار. */
function looksLikeHealthySqlite(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(16);
      const bytes = fs.readSync(fd, buf, 0, 16, 0);
      if (bytes < 16) return false;
      if (buf.toString("latin1") !== SQLITE_HEADER) return false;
      return fs.fstatSync(fd).size >= 512; // فایل صفر/ناقص بایتی خراب در نظر گرفته می‌شود.
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

/** آیا مسیر داخل پوشهٔ موقت سیستم است؟ (منبع دادهٔ ناپایدار) */
function isUnderSystemTemp(dbPath: string): boolean {
  const tmp = fs.realpathSync(path.resolve(os.tmpdir()));
  let target = path.resolve(dbPath);
  try {
    target = fs.realpathSync(target);
  } catch {
    // فایل هنوز وجود ندارد؛ همان مسیر مقایسه شود.
  }
  return target === tmp || target.startsWith(tmp + path.sep);
}
