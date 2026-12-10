import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * لایهٔ ذخیره‌سازی خصوصی پیوست‌ها — v1.5 (بخش ۲۹ سند).
 *
 *  - ذخیره در فضای خصوصی و پایدار، خارج از public/ — اول BEIDAR_DATA_DIR/uploads
 *    و در نبود آن پوشهٔ db/uploads کنار دیتابیس (الگوی همان db-writable).
 *  - نام روی دیسک تصادفی و امن است؛ نام اصلی فقط در Metadata.
 *  - اگر فضای پایدار در دسترس نباشد، بارگذاری غیرفعال می‌شود (نه ذخیره در /tmp).
 */

const DATA_DIR = process.env.BIDAR_DATA_DIR || process.env.BEIDAR_DATA_DIR;
const PERSISTENT_CANDIDATES = [
  DATA_DIR ? path.join(DATA_DIR, "uploads") : null,
  path.join(process.cwd(), "db", "uploads"),
];

let resolvedDir: string | null = null;

export function attachmentsDir(): string | null {
  if (resolvedDir) return resolvedDir;
  for (const dir of PERSISTENT_CANDIDATES) {
    if (!dir) continue;
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const stat = fs.lstatSync(dir);
      // Do not follow a symlink for the private attachment root.
      if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
      try {
        fs.chmodSync(dir, 0o700);
      } catch {
        // The directory is not safe unless effective permissions are private.
      }
      const effectiveMode = fs.statSync(/*turbopackIgnore: true*/ dir).mode & 0o777;
      if ((effectiveMode & 0o077) !== 0) continue;
      fs.accessSync(dir, fs.constants.W_OK);
      resolvedDir = dir;
      return dir;
    } catch {
      continue;
    }
  }
  return null;
}

export function isAttachmentsAvailable(): boolean {
  return attachmentsDir() !== null;
}

/** فرمت‌های مجاز نسخهٔ ۱.۵ — SVG و فایل‌های اجرایی پذیرفته نمی‌شوند. */
export const ALLOWED_EXTENSIONS: Record<string, { mimes: string[]; archive?: boolean }> = {
  jpg: { mimes: ["image/jpeg"] },
  jpeg: { mimes: ["image/jpeg"] },
  png: { mimes: ["image/png"] },
  webp: { mimes: ["image/webp"] },
  gif: { mimes: ["image/gif"] },
  pdf: { mimes: ["application/pdf"] },
  doc: { mimes: ["application/msword"] },
  docx: { mimes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"] },
  xls: { mimes: ["application/vnd.ms-excel"] },
  xlsx: { mimes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] },
  csv: { mimes: ["text/csv", "text/plain"] },
  ppt: { mimes: ["application/vnd.ms-powerpoint"] },
  pptx: { mimes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"] },
  txt: { mimes: ["text/plain"] },
  md: { mimes: ["text/plain", "text/markdown"] },
  zip: { mimes: ["application/zip", "application/x-zip-compressed"], archive: true },
  rar: { mimes: ["application/x-rar-compressed", "application/vnd.rar", "application/x-rar"], archive: true },
};

export type AttachmentValidation =
  | { ok: true; extension: string; mimeType: string }
  | { ok: false; error: string };

/** بررسی پسوند و MIME واقعی فایل (به نام فایل اعتماد نمی‌شود). */
export function validateFile(
  name: string,
  mimeType: string,
  buffer: Buffer
): AttachmentValidation {
  const ext = (name.split(".").pop() || "").toLowerCase();
  const spec = ALLOWED_EXTENSIONS[ext];
  if (!spec) {
    return { ok: false, error: "این نوع فایل مجاز نیست. تصویر، PDF، Office، متن و ZIP/RAR مجازند." };
  }
  if (mimeType && !spec.mimes.includes(mimeType.toLowerCase())) {
    return { ok: false, error: `نوع فایل (${mimeType}) با پسوند آن سازگار نیست.` };
  }

  // Verify content signatures; never accept an empty/truncated file for
  // formats whose binary signature is known.
  const startsWith = (bytes: number[]) =>
    buffer.length >= bytes.length && bytes.every((byte, index) => buffer[index] === byte);
  const isZip = buffer.length >= 4 &&
    buffer[0] === 0x50 && buffer[1] === 0x4b &&
    [0x03, 0x05, 0x07].includes(buffer[2]) &&
    [0x04, 0x06, 0x08].includes(buffer[3]);

  if (["png", "jpg", "jpeg", "webp", "gif", "pdf", "zip", "rar", "doc", "xls", "ppt",
       "docx", "xlsx", "pptx"].includes(ext) && buffer.length < 8) {
    return { ok: false, error: "محتوای فایل ناقص یا خالی است." };
  }
  if (ext === "png" && !startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { ok: false, error: "محتوای فایل PNG معتبر نیست." };
  }
  if ((ext === "jpg" || ext === "jpeg") && !startsWith([0xff, 0xd8, 0xff])) {
    return { ok: false, error: "محتوای فایل JPEG معتبر نیست." };
  }
  if (ext === "gif" && !["GIF87a", "GIF89a"].includes(buffer.subarray(0, 6).toString("ascii"))) {
    return { ok: false, error: "محتوای فایل GIF معتبر نیست." };
  }
  if (ext === "webp" &&
      (buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
       buffer.subarray(8, 12).toString("ascii") !== "WEBP")) {
    return { ok: false, error: "محتوای فایل WebP معتبر نیست." };
  }
  if (ext === "pdf" && buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return { ok: false, error: "محتوای فایل PDF معتبر نیست." };
  }
  if (["zip", "docx", "xlsx", "pptx"].includes(ext) && !isZip) {
    return { ok: false, error: "محتوای فایل فشرده/Office معتبر نیست." };
  }
  if (ext === "rar") {
    const rar4 = buffer.subarray(0, 7).toString("hex") === "526172211a0700";
    const rar5 = buffer.subarray(0, 8).toString("hex") === "526172211a070100";
    if (!rar4 && !rar5) return { ok: false, error: "محتوای فایل RAR معتبر نیست." };
  }
  if (["doc", "xls", "ppt"].includes(ext) &&
      buffer.subarray(0, 8).toString("hex") !== "d0cf11e0a1b11ae1") {
    return { ok: false, error: "محتوای فایل Office معتبر نیست." };
  }

  return { ok: true, extension: ext, mimeType: spec.mimes[0] };
}

export type StoredFile = { storageKey: string; sizeBytes: number; checksum: string };

/** ذخیرهٔ امن فایل با نام تصادفی. */
export function storeFile(buffer: Buffer): StoredFile | null {
  const dir = attachmentsDir();
  if (!dir) return null;
  const storageKey = crypto.randomBytes(24).toString("hex");
  const filePath = path.join(/*turbopackIgnore: true*/ dir, storageKey);
  // wx avoids silently overwriting an existing path (including an unexpected
  // collision or pre-created file); the key is cryptographically random.
  fs.writeFileSync(filePath, buffer, { mode: 0o600, flag: "wx" });
  return {
    storageKey,
    sizeBytes: buffer.length,
    checksum: crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 32),
  };
}

/** خواندن فایل برای دانلود امن. */
export function readStoredFile(storageKey: string): Buffer | null {
  // جلوگیری از path traversal: کلید باید هگز ساده باشد
  if (!/^[a-f0-9]{16,64}$/i.test(storageKey)) return null;
  const dir = attachmentsDir();
  if (!dir) return null;
  const filePath = path.join(/*turbopackIgnore: true*/ dir, storageKey);
  try {
    return fs.readFileSync(/*turbopackIgnore: true*/ filePath);
  } catch {
    return null;
  }
}

/** حذف فیزیکی فایل (فقط وقتی Metadata حذف قطعی می‌شود). */
export function deleteStoredFile(storageKey: string): void {
  if (!/^[a-f0-9]{16,64}$/i.test(storageKey)) return;
  const dir = attachmentsDir();
  if (!dir) return;
  try {
    fs.unlinkSync(path.join(/*turbopackIgnore: true*/ dir, storageKey));
  } catch {
    // نادیده گرفتن خطای حذف فیزیکی؛ رکورد حذف نرم است
  }
}

export function isImageMime(mime: string): boolean {
  return mime.startsWith("image/");
}
