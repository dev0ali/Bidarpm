import crypto from "node:crypto";

export const TEMP_PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";

/**
 * تولید رمز موقت تصادفی سمت سرور با طول پیش‌فرض ۸ کاراکتر.
 * بدون کاراکترهای مبهم (0/O/1/l/I)؛ فقط یک‌بار به مدیر برگردانده می‌شود و لاگ نمی‌شود.
 */
export function generateTempPassword(length = 8): string {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += TEMP_PASSWORD_ALPHABET[crypto.randomInt(0, TEMP_PASSWORD_ALPHABET.length)];
  }
  return result;
}
